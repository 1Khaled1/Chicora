"""Orders: placing an order (shop), following it (customer), managing it (backoffice).

Life of an order (cash on delivery):
  pending → confirmed → preparing → handed_over → tracking_available → in_delivery → delivered
  and, at any point before delivery, cancelled (final; the items go back into stock).
Every change is kept in `history` (status, time, who) so the team and the customer can see it.
"""
from __future__ import annotations

import re
import secrets
import time

from flask import Blueprint, current_app, g, jsonify, request

from .security import RateLimit, client_ip, error, login_required, new_id, now, order_limit

bp = Blueprint("orders", __name__, url_prefix="/api")

FLOW = ("pending", "confirmed", "preparing", "handed_over", "tracking_available", "in_delivery", "delivered")
STATUSES = FLOW + ("cancelled",)
LEGACY = {"shipped": "handed_over"}  # status names used before December 2026
TO_PROCESS = ("pending", "confirmed", "preparing")
NEEDS_TRACKING = ("tracking_available",)  # the tracking number must be known from here
PHONE_RE = re.compile(r"^[+\d][\d\s]{7,18}$")
NUMBER_RE = re.compile(r"^CH-\d{6}-[A-Z0-9]{4}$")
track_limit = RateLimit(15, 600)  # order look-ups by customers, per IP


def digits(phone: str) -> str:
    return re.sub(r"\D", "", phone or "")


def normalize(o: dict) -> dict:
    """Older orders: map old status names and give them a history."""
    o = dict(o)
    o["status"] = LEGACY.get(o.get("status"), o.get("status"))
    if not o.get("history"):
        o["history"] = [{"status": "pending", "at": o.get("created_at"), "by": None}]
        if o["status"] != "pending":
            o["history"].append({"status": o["status"], "at": o.get("updated_at") or o.get("created_at"), "by": None})
    o["history"] = [dict(h, status=LEGACY.get(h["status"], h["status"])) for h in o["history"]]
    o.setdefault("carrier", "")
    o.setdefault("tracking_number", "")
    o.setdefault("internal_note", "")
    o.setdefault("customer_note", "")
    return o


def new_number(store) -> str:
    """CH-YYMMDD-XXXX: readable on the phone, unique, not guessable from the previous one."""
    day = time.strftime("%y%m%d", time.gmtime())
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O or 1/I to avoid confusion
    while True:
        n = f"CH-{day}-" + "".join(secrets.choice(alphabet) for _ in range(4))
        if not store.find_one("orders", number=n):
            return n


# ---------------- shop: place an order ----------------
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
    note = str(cust.get("note", "") or "").strip()[:300]
    if not (name and city and address) or not PHONE_RE.match(phone):
        return error("invalid_customer")
    raw = body.get("items")
    if not isinstance(raw, list) or not 0 < len(raw) <= 30:
        return error("invalid_items")

    from .catalog import _public  # product display data, snapshotted into the order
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
        pub = _public(p)
        lines.append({"product_id": p["id"], "name_fr": p["name_fr"], "name_ar": p["name_ar"],
                      "size": size, "qty": qty, "unit_price": p["price"],
                      # snapshot so the order still shows the item if the product changes later
                      "image_url": pub.get("image_url"), "illustration": pub.get("illustration"),
                      "palette": p.get("palette"), "brand": p.get("brand", ""),
                      "department": pub.get("department")})
        total += p["price"] * qty

    for ln in lines:  # price & stock always come from the server, never the browser
        p = store.get("products", ln["product_id"])
        store.update("products", p["id"], {"stock": p["stock"] - ln["qty"]})

    order_limit.hit(client_ip())
    t = now()
    order = store.insert("orders", {
        "id": new_id(), "number": new_number(store),
        "customer": {"name": name, "phone": phone, "city": city, "address": address},
        "customer_note": note, "items": lines, "total": round(total, 3), "payment": "cash_on_delivery",
        "status": "pending", "history": [{"status": "pending", "at": t, "by": None}],
        "carrier": "", "tracking_number": "", "internal_note": "", "created_at": t,
    })
    return jsonify({"order": {"id": order["id"], "number": order["number"], "total": order["total"]}}), 201


# ---------------- shop: a customer follows an order ----------------
@bp.post("/orders/track")
def track_order():
    """Needs the order number AND the phone number used for it, so nobody can browse orders."""
    ip = client_ip()
    if track_limit.exceeded(ip):
        return error("too_many_attempts", 429)
    body = request.get_json(silent=True) or {}
    number = str(body.get("number", "")).strip().upper()[:20]
    phone = digits(str(body.get("phone", "")))[-8:]
    track_limit.hit(ip)
    o = current_app.store.find_one("orders", number=number) if NUMBER_RE.match(number) else None
    if not o or len(phone) < 8 or digits(o["customer"]["phone"])[-8:] != phone:
        return error("order_not_found", 404)
    o = normalize(o)
    return jsonify({"order": {
        "number": o["number"], "status": o["status"], "created_at": o["created_at"],
        "history": [{"status": h["status"], "at": h["at"]} for h in o["history"]],
        "carrier": o["carrier"], "tracking_number": o["tracking_number"],
        "total": o["total"], "city": o["customer"]["city"],
        "items": [{k: it.get(k) for k in ("name_fr", "name_ar", "size", "qty", "unit_price")} for it in o["items"]],
    }})


# ---------------- backoffice ----------------
@bp.get("/admin/orders")
@login_required
def admin_orders():
    items = [normalize(o) for o in current_app.store.all("orders")]
    counts = {s: sum(1 for o in items if o["status"] == s) for s in STATUSES}
    status = request.args.get("status", "")
    if status == "to_process":
        items = [o for o in items if o["status"] in TO_PROCESS]
    elif status in STATUSES:
        items = [o for o in items if o["status"] == status]
    q = request.args.get("q", "").strip().lower()[:60]
    if q:
        qd = digits(q)
        items = [o for o in items if q in o["number"].lower() or q in o["customer"]["name"].lower()
                 or q in o["customer"]["city"].lower() or (len(qd) >= 3 and qd in digits(o["customer"]["phone"]))
                 or q in (o.get("tracking_number") or "").lower()]
    items.sort(key=lambda o: -o.get("created_at", 0))
    return jsonify({"orders": items, "counts": counts})


@bp.get("/admin/orders/<oid>")
@login_required
def admin_order(oid):
    o = current_app.store.get("orders", oid)
    if not o:
        return error("not_found", 404)
    return jsonify({"order": normalize(o)})


@bp.patch("/admin/orders/<oid>")
@login_required
def admin_update_order(oid):
    store = current_app.store
    raw = store.get("orders", oid)
    if not raw:
        return error("not_found", 404)
    o = normalize(raw)
    body = request.get_json(silent=True) or {}
    changes: dict = {}
    for k, n in (("carrier", 60), ("tracking_number", 60), ("internal_note", 1000)):
        if k in body:
            changes[k] = str(body.get(k) or "").strip()[:n]

    status = body.get("status", o["status"])
    if status not in STATUSES:
        return error("invalid_status")
    if status != o["status"]:
        if o["status"] == "cancelled":
            return error("order_closed", 409)  # a cancelled order stays cancelled
        if status in NEEDS_TRACKING and not changes.get("tracking_number", o["tracking_number"]):
            return error("tracking_required")
        if status == "cancelled":  # the items go back into stock
            for it in o["items"]:
                p = store.get("products", it["product_id"])
                if p:
                    store.update("products", p["id"], {"stock": p.get("stock", 0) + it["qty"]})
        changes["status"] = status
        changes["history"] = o["history"] + [{"status": status, "at": now(), "by": g.user.get("name") or g.user["email"]}]
    elif status in NEEDS_TRACKING and "tracking_number" in changes and not changes["tracking_number"]:
        return error("tracking_required")
    changes["updated_at"] = now()
    return jsonify({"order": normalize(store.update("orders", oid, changes))})
