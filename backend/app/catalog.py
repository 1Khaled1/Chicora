"""Products (public + backoffice) and orders."""
from __future__ import annotations

import re

from flask import Blueprint, current_app, g, jsonify, request

from .media import LOCAL_URL_RE, product_images, remove_if_orphan

MAX_IMAGES = 8
from .security import client_ip, error, login_required, new_id, now, order_limit
from .departments import PALETTES, active_dept_keys, categories_of, category_labels, get_dept
from .taxonomy import ensure_brand, type_exists, types_by_key

bp = Blueprint("catalog", __name__, url_prefix="/api")

CONDITIONS = ("new", "used")
# Departments, their categories (departments.py) and product types (taxonomy.py) are data
# managed from the backoffice; a department's record says which rules its products follow.
GRADES = ("like_new", "very_good", "good")  # only for used items
ORDER_STATUSES = ("pending", "confirmed", "shipped", "delivered", "cancelled")
PHONE_RE = re.compile(r"^[+\d][\d\s]{7,18}$")
URL_RE = re.compile(r"^https://[^\s\"'<>]{4,500}$")


def _public(p: dict, types: dict | None = None, cats: dict | None = None) -> dict:
    t = (types if types is not None else types_by_key()).get(p.get("kind")) or {}
    c = (cats if cats is not None else category_labels()).get((_dept(p), p.get("category"))) or {}
    return {k: p.get(k) for k in (
        "id", "name_fr", "name_ar", "description_fr", "description_ar", "price", "old_price",
        "condition", "grade", "category", "kind", "sizes", "stock", "image_url", "palette", "brand",
        "warranty_months", "created_at",
    )} | {
        "images": product_images(p),
        "department": p.get("department") or "fashion",
        "kind_label_fr": t.get("name_fr", p.get("kind")),
        "kind_label_ar": t.get("name_ar", p.get("kind")),
        "illustration": t.get("illustration", p.get("kind")),
        "category_label_fr": c.get("name_fr", p.get("category")),
        "category_label_ar": c.get("name_ar", p.get("category")),
    }


def _dept(p: dict) -> str:
    return p.get("department") or "fashion"  # records created before the appliances launch


# ---------------- public ----------------
@bp.get("/products")
def list_products():
    live = active_dept_keys()  # a hidden department hides its products
    items = [p for p in current_app.store.all("products") if p.get("active") and _dept(p) in live]
    cond = request.args.get("condition")
    cat = request.args.get("category")
    dept = request.args.get("department")
    if dept:
        items = [p for p in items if _dept(p) == dept]
    q = request.args.get("q", "").strip().lower()[:60]
    if cond in CONDITIONS:
        items = [p for p in items if p["condition"] == cond]
    if cat:
        items = [p for p in items if p["category"] == cat]
    if q:
        items = [p for p in items if q in " ".join(
            str(p.get(k, "")) for k in ("name_fr", "name_ar", "brand")).lower()]
    sort = request.args.get("sort", "new")
    if sort == "price_asc":
        items.sort(key=lambda p: p["price"])
    elif sort == "price_desc":
        items.sort(key=lambda p: -p["price"])
    else:
        items.sort(key=lambda p: -p.get("created_at", 0))
    types, cats = types_by_key(), category_labels()
    return jsonify({"products": [_public(p, types, cats) for p in items]})


@bp.get("/products/<pid>")
def get_product(pid):
    p = current_app.store.get("products", pid)
    if not p or not p.get("active") or _dept(p) not in active_dept_keys():
        return error("not_found", 404)
    return jsonify({"product": _public(p)})


@bp.post("/orders")
def create_order():
    if order_limit.exceeded(client_ip()):
        return error("too_many_orders", 429)
    body = request.get_json(silent=True) or {}
    cust = body.get("customer") or {}
    name = str(cust.get("name", "")).strip()[:80]
    phone = str(cust.get("phone", "")).strip()[:20]
    city = str(cust.get("city", "")).strip()[:60]
    address = str(cust.get("address", "")).strip()[:200]
    if not (name and city and address) or not PHONE_RE.match(phone):
        return error("invalid_customer")
    raw = body.get("items")
    if not isinstance(raw, list) or not 0 < len(raw) <= 30:
        return error("invalid_items")

    store = current_app.store
    lines, total = [], 0.0
    for it in raw:
        if not isinstance(it, dict):
            return error("invalid_items")
        p = store.get("products", str(it.get("product_id", "")))
        try:
            qty = int(it.get("qty", 1))
        except (TypeError, ValueError):
            return error("invalid_items")
        if not p or not p.get("active") or not 1 <= qty <= 10:
            return error("invalid_items")
        if p["stock"] < qty:
            return error("out_of_stock", 409)
        size = str(it.get("size", ""))[:10]
        if p.get("sizes") and size not in p["sizes"]:
            return error("invalid_size")
        lines.append({"product_id": p["id"], "name_fr": p["name_fr"], "name_ar": p["name_ar"],
                      "size": size, "qty": qty, "unit_price": p["price"]})
        total += p["price"] * qty

    for ln in lines:  # price & stock are always taken from the server, never the client
        p = store.get("products", ln["product_id"])
        store.update("products", p["id"], {"stock": p["stock"] - ln["qty"]})

    order_limit.hit(client_ip())
    order = store.insert("orders", {
        "id": new_id(), "number": f"CH-{now() % 1000000:06d}",
        "customer": {"name": name, "phone": phone, "city": city, "address": address},
        "items": lines, "total": round(total, 3), "payment": "cash_on_delivery",
        "status": "pending", "created_at": now(),
    })
    return jsonify({"order": {"id": order["id"], "number": order["number"], "total": order["total"]}}), 201


# ---------------- backoffice ----------------
def _clean_product(body: dict, partial: bool = False, existing: dict | None = None):
    out = {}
    dept = body.get("department") or (_dept(existing) if existing else "fashion")
    info = get_dept(dept)
    if not info:
        raise ValueError("invalid_department")
    if info.get("new_only"):
        if body.get("condition") not in (None, "", "new"):
            raise ValueError("new_only")
        body = {**body, "condition": "new", "grade": None}  # always new, never graded
    if "department" in body or not partial:
        out["department"] = dept
    if existing and dept != _dept(existing) and not ("category" in body and "kind" in body):
        raise ValueError("invalid_category")  # moving department needs a new category + type

    def text(key, maxlen, required):
        if key in body or not partial:
            v = str(body.get(key, "") or "").strip()[:maxlen]
            if required and not v:
                raise ValueError("missing_fields")
            out[key] = v

    text("name_fr", 120, True)
    text("name_ar", 120, True)
    text("description_fr", 2000, False)
    text("description_ar", 2000, False)
    text("brand", 60, False)

    for key, required in (("price", True), ("old_price", False)):
        if key in body or not partial:
            v = body.get(key)
            if v in (None, "") and not required:
                out[key] = None
                continue
            try:
                v = round(float(v), 3)
            except (TypeError, ValueError):
                raise ValueError("invalid_price")
            if not 0 < v < 100000:
                raise ValueError("invalid_price")
            out[key] = v
    if "stock" in body or not partial:
        try:
            out["stock"] = max(0, min(int(body.get("stock", 0)), 100000))
        except (TypeError, ValueError):
            raise ValueError("invalid_stock")
    if "condition" in body or not partial:
        if body.get("condition") not in CONDITIONS:
            raise ValueError("invalid_condition")
        out["condition"] = body["condition"]
    if "grade" in body or not partial:
        g_ = body.get("grade") or None
        if g_ is not None and g_ not in GRADES:
            raise ValueError("invalid_grade")
        out["grade"] = g_
    if "category" in body or not partial:
        if body.get("category") not in {c["key"] for c in categories_of(dept)}:
            raise ValueError("invalid_category")
        out["category"] = body["category"]
    if "kind" in body or not partial:
        if not type_exists(dept, str(body.get("kind", ""))):
            raise ValueError("invalid_kind")
        out["kind"] = body["kind"]
    if "palette" in body or not partial:
        pal = body.get("palette") or "rose"
        out["palette"] = pal if pal in PALETTES else "rose"
    if "sizes" in body or not partial:
        sizes = body.get("sizes") or []
        if isinstance(sizes, str):
            sizes = [s for s in re.split(r"[,\s]+", sizes) if s]
        if not isinstance(sizes, list):
            raise ValueError("invalid_sizes")
        clean = []
        for s in (str(s).strip()[:10] for s in sizes):
            if s and s not in clean:
                clean.append(s)
        out["sizes"] = clean[:40]  # shoes alone go from 20 to 48 (29 sizes)
    if not info.get("has_sizes"):
        out["sizes"] = []

    if not info.get("has_warranty"):
        body = {**body, "warranty_months": None}
    if "warranty_months" in body or not partial:
        w = body.get("warranty_months")
        if w in (None, ""):
            out["warranty_months"] = None
        else:
            try:
                out["warranty_months"] = max(0, min(int(w), 120))
            except (TypeError, ValueError):
                raise ValueError("invalid_warranty")
    # Photos: `images` (main photo first). Older clients send a single `image_url`.
    if "images" in body or "image_url" in body or not partial:
        raw = body.get("images")
        if raw is None:
            raw = [body.get("image_url")] if body.get("image_url") else []
        if not isinstance(raw, list) or len(raw) > MAX_IMAGES:
            raise ValueError("invalid_images")
        imgs = []
        for u in (str(x or "").strip() for x in raw):
            if not (URL_RE.match(u) or LOCAL_URL_RE.match(u)):
                raise ValueError("invalid_image_url")
            if u not in imgs:
                imgs.append(u)
        out["images"] = imgs
        out["image_url"] = imgs[0] if imgs else None  # main photo, used by lists and the cart
    if "active" in body or not partial:
        out["active"] = bool(body.get("active", True))
    if out.get("condition") == "new":
        out["grade"] = None
    return out


@bp.get("/admin/products")
@login_required
def admin_products():
    items = sorted(current_app.store.all("products"), key=lambda p: -p.get("created_at", 0))
    dept = request.args.get("department")
    if dept:
        items = [p for p in items if _dept(p) == dept]
    types, cats = types_by_key(), category_labels()
    return jsonify({"products": [dict(_public(p, types, cats), active=p.get("active")) for p in items]})


@bp.post("/admin/products")
@login_required
def admin_create_product():
    try:
        data = _clean_product(request.get_json(silent=True) or {})
    except ValueError as e:
        return error(str(e))
    data.update(id=new_id(), created_at=now(), created_by=g.user["id"])
    ensure_brand(data["department"], data.get("brand", ""))
    p = current_app.store.insert("products", data)
    return jsonify({"product": p}), 201


@bp.put("/admin/products/<pid>")
@login_required
def admin_update_product(pid):
    old = current_app.store.get("products", pid)
    if not old:
        return error("not_found", 404)
    try:
        data = _clean_product(request.get_json(silent=True) or {}, partial=True, existing=old)
    except ValueError as e:
        return error(str(e))
    data["updated_at"] = now()
    product = current_app.store.update("products", pid, data)
    ensure_brand(product.get("department") or "fashion", product.get("brand", ""))
    remove_if_orphan(*(set(product_images(old)) - set(product_images(product))))
    return jsonify({"product": product})


@bp.delete("/admin/products/<pid>")
@login_required
def admin_delete_product(pid):
    old = current_app.store.get("products", pid)
    if not old or not current_app.store.delete("products", pid):
        return error("not_found", 404)
    remove_if_orphan(*product_images(old))
    return jsonify({"ok": True})


@bp.get("/admin/orders")
@login_required
def admin_orders():
    items = sorted(current_app.store.all("orders"), key=lambda o: -o.get("created_at", 0))
    return jsonify({"orders": items})


@bp.patch("/admin/orders/<oid>")
@login_required
def admin_update_order(oid):
    status = (request.get_json(silent=True) or {}).get("status")
    if status not in ORDER_STATUSES:
        return error("invalid_status")
    o = current_app.store.update("orders", oid, {"status": status, "updated_at": now()})
    if not o:
        return error("not_found", 404)
    return jsonify({"order": o})


@bp.get("/admin/stats")
@login_required
def admin_stats():
    s = current_app.store
    products, orders = s.all("products"), s.all("orders")
    return jsonify({
        "products": len(products),
        "products_new": sum(1 for p in products if p["condition"] == "new"),
        "products_used": sum(1 for p in products if p["condition"] == "used"),
        "low_stock": sum(1 for p in products if p.get("stock", 0) <= 2),
        "orders": len(orders),
        "orders_pending": sum(1 for o in orders if o["status"] == "pending"),
        "revenue": round(sum(o["total"] for o in orders if o["status"] != "cancelled"), 3),
        "admins": len(s.all("users")),
        "departments": {d["key"]: sum(1 for p in products if _dept(p) == d["key"])
                        for d in s.all("departments")},
    })
