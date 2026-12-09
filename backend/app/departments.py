"""Departments (rayons / shop tabs) and their categories, managed from the backoffice.

A department is a tab of the shop (Vêtements, Électroménager, Accessoires, …). Its record
carries the rules its products follow:
  new_only      every product is new (no "used" condition, no grade)
  has_sizes     products may have sizes (XS–XXL, or EU 20–48 for the shoe drawing)
  has_warranty  products may have a warranty in months
  used_word     how "used" is called: "second_hand" (Seconde main) or "occasion"
Each department has its own categories (Femme, Cuisine, Unisexe, …), types and brands.
The three original departments are seeded on first boot; admins can add more.
"""
from __future__ import annotations

import re
import unicodedata

from flask import Blueprint, current_app, g, jsonify, request

from .security import error, login_required, new_id, now
from .taxonomy import ILLUSTRATIONS

bp = Blueprint("departments", __name__, url_prefix="/api")

PALETTES = ("rose", "sand", "ink", "olive", "sky", "plum", "steel")
ICONS = ("hanger", "washer", "watch", "shop", "sparkle", "box", "leaf", "tag", "image", "home",
         "truck", "bag")
USED_WORDS = ("second_hand", "occasion")

BUILTIN_DEPARTMENTS = [
    {
        "key": "fashion", "name_fr": "Vêtements", "name_ar": "ملابس",
        "description_fr": "Mode femme, homme et enfant, neuve et seconde main.",
        "description_ar": "أزياء نسائية ورجالية وللأطفال، جديدة ومستعملة.",
        "icon": "hanger", "illustration": "dress", "palette": "rose",
        "new_only": False, "has_sizes": True, "has_warranty": False, "used_word": "second_hand",
        "categories": [("women", "Femme", "نساء"), ("men", "Homme", "رجال"), ("kids", "Enfant", "أطفال")],
    },
    {
        "key": "appliances", "name_fr": "Électroménager", "name_ar": "أجهزة كهرومنزلية",
        "description_fr": "Réfrigérateurs, lave-linge, cuisinières, climatiseurs… neufs et d'occasion testés.",
        "description_ar": "ثلاجات، غسالات، طباخات، مكيفات… جديدة ومستعملة مختبرة.",
        "icon": "washer", "illustration": "washer", "palette": "steel",
        "new_only": False, "has_sizes": False, "has_warranty": True, "used_word": "occasion",
        "categories": [("kitchen", "Cuisine", "المطبخ"), ("laundry", "Lavage", "الغسيل"),
                       ("climate", "Climatisation", "التكييف"), ("small", "Petit électroménager", "أجهزة صغيرة")],
    },
    {
        "key": "accessories", "name_fr": "Accessoires", "name_ar": "إكسسوارات",
        "description_fr": "Sacs, montres, lunettes, bijoux, ceintures… uniquement du neuf.",
        "description_ar": "حقائب، ساعات، نظارات، مجوهرات، أحزمة… جديدة فقط.",
        "icon": "watch", "illustration": "watch", "palette": "sand",
        "new_only": True, "has_sizes": True, "has_warranty": True, "used_word": "second_hand",
        "categories": [("women", "Femme", "نساء"), ("men", "Homme", "رجال"), ("kids", "Enfant", "أطفال"),
                       ("unisex", "Unisexe", "للجنسين")],
    },
]

DEPT_FIELDS = ("key", "name_fr", "name_ar", "description_fr", "description_ar", "icon", "illustration",
               "palette", "new_only", "has_sizes", "has_warranty", "used_word", "position", "active",
               "builtin")


# ---------------- helpers used by the catalogue ----------------
def seed_departments(store) -> None:
    if store.all("departments"):
        return
    for pos, d in enumerate(BUILTIN_DEPARTMENTS):
        rec = {k: v for k, v in d.items() if k != "categories"}
        store.insert("departments", rec | {"id": d["key"], "position": pos, "active": True,
                                           "builtin": True, "created_at": now()})
        for cpos, (key, fr, ar) in enumerate(d["categories"]):
            store.insert("categories", {"id": new_id(), "key": key, "department": d["key"],
                                        "name_fr": fr, "name_ar": ar, "position": cpos,
                                        "created_at": now()})


def get_dept(key: str | None) -> dict | None:
    return current_app.store.find_one("departments", key=key) if key else None


def dept_exists(key: str | None) -> bool:
    return get_dept(key) is not None


def categories_of(dept: str) -> list[dict]:
    cats = [c for c in current_app.store.all("categories") if c["department"] == dept]
    return sorted(cats, key=lambda c: c.get("position", 0))


def category_labels() -> dict[tuple[str, str], dict]:
    return {(c["department"], c["key"]): c for c in current_app.store.all("categories")}


def active_dept_keys() -> set[str]:
    return {d["key"] for d in current_app.store.all("departments") if d.get("active", True)}


def slugify(text: str, taken: set[str], fallback: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:24].strip("-") or fallback
    base, n = s, 2
    while s in taken:
        s = f"{base}-{n}"
        n += 1
    return s


def _public_dept(d: dict, cats: list[dict], counts: dict | None = None) -> dict:
    out = {k: d.get(k) for k in DEPT_FIELDS}
    out["categories"] = [{k: c.get(k) for k in ("id", "key", "name_fr", "name_ar")} for c in cats]
    if counts is not None:
        out["products"] = counts.get(d["key"], 0)
        for c in out["categories"]:
            c["products"] = counts.get((d["key"], c["key"]), 0)
    return out


def _all_depts(include_inactive: bool, with_counts: bool) -> list[dict]:
    store = current_app.store
    depts = sorted(store.all("departments"), key=lambda d: d.get("position", 0))
    if not include_inactive:
        depts = [d for d in depts if d.get("active", True)]
    counts = None
    if with_counts:
        counts = {}
        for p in store.all("products"):
            dk = p.get("department") or "fashion"
            counts[dk] = counts.get(dk, 0) + 1
            counts[(dk, p.get("category"))] = counts.get((dk, p.get("category")), 0) + 1
    cats = store.all("categories")
    return [_public_dept(d, sorted([c for c in cats if c["department"] == d["key"]],
                                   key=lambda c: c.get("position", 0)), counts) for d in depts]


def _names(body: dict, required: bool = True) -> dict:
    out = {}
    for k in ("name_fr", "name_ar"):
        if k in body or required:
            v = str(body.get(k, "")).strip()[:60]
            if not v:
                raise ValueError("missing_fields")
            out[k] = v
    return out


def _settings(body: dict, partial: bool) -> dict:
    out = {}
    for k in ("description_fr", "description_ar"):
        if k in body or not partial:
            out[k] = str(body.get(k, "") or "").strip()[:200]
    for k, allowed, default in (("icon", ICONS, "shop"), ("illustration", ILLUSTRATIONS, "other"),
                                ("palette", PALETTES, "sand"), ("used_word", USED_WORDS, "second_hand")):
        if k in body or not partial:
            v = body.get(k, default)
            if v not in allowed:
                raise ValueError(f"invalid_{k}")
            out[k] = v
    for k, default in (("new_only", False), ("has_sizes", False), ("has_warranty", False), ("active", True)):
        if k in body or not partial:
            out[k] = bool(body.get(k, default))
    return out


# ---------------- public ----------------
@bp.get("/departments")
def list_departments():
    return jsonify({"departments": _all_depts(include_inactive=False, with_counts=False)})


# ---------------- backoffice ----------------
@bp.get("/admin/departments")
@login_required
def admin_list_departments():
    return jsonify({"departments": _all_depts(include_inactive=True, with_counts=True)})


@bp.post("/admin/departments")
@login_required
def create_department():
    body = request.get_json(silent=True) or {}
    store = current_app.store
    try:
        rec = _names(body) | _settings(body, partial=False)
        first_cat = _names({"name_fr": body.get("category_fr") or "Général",
                            "name_ar": body.get("category_ar") or "عام"})
    except ValueError as e:
        return error(str(e))
    depts = store.all("departments")
    if any(d["name_fr"].casefold() == rec["name_fr"].casefold() for d in depts):
        return error("department_exists", 409)
    key = slugify(rec["name_fr"], {d["key"] for d in depts}, "rayon")
    rec |= {"id": key, "key": key, "position": max((d.get("position", 0) for d in depts), default=-1) + 1,
            "builtin": False, "created_at": now(), "created_by": g.user["id"]}
    store.insert("departments", rec)
    # A department is usable at once: it starts with one category and one generic type.
    store.insert("categories", {"id": new_id(), "department": key, "position": 0, "created_at": now(),
                                "key": slugify(first_cat["name_fr"], set(), "general")} | first_cat)
    tkey = f"c{new_id()[:10]}"
    store.insert("types", {"id": tkey, "key": tkey, "department": key, "name_fr": "Article",
                           "name_ar": "منتج", "illustration": rec["illustration"], "builtin": False,
                           "created_at": now(), "created_by": g.user["id"]})
    return jsonify({"department": _public_dept(rec, categories_of(key))}), 201


@bp.patch("/admin/departments/<key>")
@login_required
def update_department(key):
    d = get_dept(key)
    if not d:
        return error("not_found", 404)
    body = request.get_json(silent=True) or {}
    try:
        changes = _names(body, required=False) | _settings(body, partial=True)
    except ValueError as e:
        return error(str(e))
    store = current_app.store
    if "move" in body:  # -1 = up, +1 = down: swap with the neighbour
        depts = sorted(store.all("departments"), key=lambda x: x.get("position", 0))
        i = next(n for n, x in enumerate(depts) if x["key"] == key)
        j = i + (1 if body["move"] == 1 else -1)
        if 0 <= j < len(depts):
            depts[i], depts[j] = depts[j], depts[i]
            for pos, x in enumerate(depts):
                store.update("departments", x["id"], {"position": pos})
    d = store.update("departments", d["id"], changes) if changes else get_dept(key)
    return jsonify({"department": _public_dept(d, categories_of(key))})


@bp.delete("/admin/departments/<key>")
@login_required
def delete_department(key):
    d = get_dept(key)
    if not d:
        return error("not_found", 404)
    store = current_app.store
    if any((p.get("department") or "fashion") == key for p in store.all("products")):
        return error("department_in_use", 409)
    if len(store.all("departments")) <= 1:
        return error("last_department", 400)
    for coll in ("categories", "types", "brands"):
        for rec in store.all(coll):
            if rec.get("department") == key:
                store.delete(coll, rec["id"])
    store.delete("departments", d["id"])
    return jsonify({"ok": True})


@bp.post("/admin/departments/<key>/categories")
@login_required
def create_category(key):
    if not get_dept(key):
        return error("not_found", 404)
    try:
        names = _names(request.get_json(silent=True) or {})
    except ValueError as e:
        return error(str(e))
    cats = categories_of(key)
    if any(c["name_fr"].casefold() == names["name_fr"].casefold() for c in cats):
        return error("category_exists", 409)
    c = current_app.store.insert("categories", {
        "id": new_id(), "department": key, "position": len(cats), "created_at": now(),
        "key": slugify(names["name_fr"], {c["key"] for c in cats}, "cat"),
    } | names)
    return jsonify({"category": {k: c[k] for k in ("id", "key", "name_fr", "name_ar")}}), 201


@bp.patch("/admin/categories/<cid>")
@login_required
def update_category(cid):
    c = current_app.store.get("categories", cid)
    if not c:
        return error("not_found", 404)
    try:
        names = _names(request.get_json(silent=True) or {}, required=False)
    except ValueError as e:
        return error(str(e))
    c = current_app.store.update("categories", cid, names)
    return jsonify({"category": {k: c[k] for k in ("id", "key", "name_fr", "name_ar")}})


@bp.delete("/admin/categories/<cid>")
@login_required
def delete_category(cid):
    store = current_app.store
    c = store.get("categories", cid)
    if not c:
        return error("not_found", 404)
    if any((p.get("department") or "fashion") == c["department"] and p.get("category") == c["key"]
           for p in store.all("products")):
        return error("category_in_use", 409)
    if len(categories_of(c["department"])) <= 1:
        return error("last_category", 400)
    store.delete("categories", cid)
    return jsonify({"ok": True})
