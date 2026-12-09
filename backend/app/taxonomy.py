"""Product types and brands, managed from the backoffice.

Types: every product has a `kind` that points to a type of its department. Built-in types
are seeded on first boot; admins can add their own (names in French + Arabic) and pick one of
the built-in SVG drawings as its illustration. A type in use cannot be deleted.

Brands: a suggestion list per department, pre-filled with well-known brands. Saving a product
with a brand that is not in the list adds it automatically.
"""
from __future__ import annotations

from flask import Blueprint, current_app, g, jsonify, request

from .security import error, login_required, new_id, now

bp = Blueprint("taxonomy", __name__, url_prefix="/api")



def _dept_ok(key) -> bool:
    from .departments import dept_exists  # late import: departments imports this module
    return dept_exists(key)

# key: (department, name_fr, name_ar). The key doubles as the name of its SVG drawing.
BUILTIN_TYPES = {
    "tshirt": ("fashion", "T-shirt", "تيشيرت"),
    "shirt": ("fashion", "Chemise", "قميص"),
    "dress": ("fashion", "Robe", "فستان"),
    "jacket": ("fashion", "Veste", "جاكيت"),
    "jeans": ("fashion", "Jean", "جينز"),
    "hoodie": ("fashion", "Sweat", "هودي"),
    "shoes": ("fashion", "Chaussures", "حذاء"),
    "fridge": ("appliances", "Réfrigérateur", "ثلاجة"),
    "washer": ("appliances", "Lave-linge", "غسالة"),
    "dishwasher": ("appliances", "Lave-vaisselle", "غسالة صحون"),
    "stove": ("appliances", "Cuisinière", "طباخة"),
    "microwave": ("appliances", "Micro-ondes", "ميكروويف"),
    "aircon": ("appliances", "Climatiseur", "مكيف"),
    "vacuum": ("appliances", "Aspirateur", "مكنسة كهربائية"),
    "blender": ("appliances", "Mixeur / blender", "خلاط"),
    "other": ("appliances", "Autre appareil", "جهاز آخر"),
    "bag": ("accessories", "Sac", "حقيبة"),
    "wallet": ("accessories", "Portefeuille", "محفظة"),
    "belt": ("accessories", "Ceinture", "حزام"),
    "watch": ("accessories", "Montre", "ساعة"),
    "sunglasses": ("accessories", "Lunettes de soleil", "نظارات شمسية"),
    "jewelry": ("accessories", "Bijou", "مجوهرات"),
    "cap": ("accessories", "Casquette / chapeau", "قبعة"),
    "scarf": ("accessories", "Foulard / écharpe", "وشاح"),
}
ILLUSTRATIONS = tuple(BUILTIN_TYPES)

BUILTIN_BRANDS = {
    "fashion": [
        "Chicora", "Vintage", "Nike", "Adidas", "Puma", "Reebok", "New Balance", "Converse", "Vans",
        "Under Armour", "Asics", "Skechers", "Fila", "Kappa", "Champion", "Ellesse", "Le Coq Sportif",
        "The North Face", "Columbia", "Timberland", "Dr. Martens", "Clarks", "Levi's", "Lee",
        "Wrangler", "Diesel", "Tommy Hilfiger", "Calvin Klein", "Ralph Lauren", "Lacoste",
        "Hugo Boss", "Guess", "Superdry", "Jack & Jones", "Vero Moda", "Only", "Zara", "Mango",
        "H&M", "Pull&Bear", "Bershka", "Stradivarius", "Massimo Dutti", "Uniqlo", "Gap", "Kiabi",
        "Celio", "Jules", "Promod", "DeFacto", "LC Waikiki", "Koton", "Mexx", "Chanel", "Dior",
        "Louis Vuitton", "Gucci", "Prada", "Hermès", "Yves Saint Laurent", "Balenciaga",
        "Givenchy", "Versace", "Dolce & Gabbana", "Burberry", "Fendi", "Valentino", "Kenzo",
        "Moncler", "Michael Kors", "Coach", "Longchamp",
    ],
    "accessories": [
        "Chicora", "Ray-Ban", "Oakley", "Persol", "Police", "Carrera", "Casio", "Swatch", "Fossil",
        "Tissot", "Seiko", "Citizen", "Daniel Wellington", "Rolex", "Omega", "Cartier", "Pandora",
        "Swarovski", "Tiffany & Co.", "Michael Kors", "Guess", "Longchamp", "Louis Vuitton",
        "Gucci", "Chanel", "Hermès", "Prada", "Dior", "Coach", "Kate Spade", "Furla", "Lacoste",
        "Tommy Hilfiger", "Calvin Klein", "Hugo Boss", "Fjällräven", "Eastpak", "Herschel",
        "Samsonite", "New Era", "Nike", "Adidas", "Puma", "Zara", "Mango", "Parfois", "Aldo",
    ],
    "appliances": [
        "Samsung", "LG", "Bosch", "Siemens", "Whirlpool", "Beko", "Arçelik", "Electrolux", "AEG",
        "Candy", "Hoover", "Indesit", "Ariston", "Brandt", "Haier", "Hisense", "Sharp",
        "Panasonic", "Toshiba", "Midea", "Gree", "Carrier", "Daikin", "Mitsubishi Electric",
        "Condor", "Biolux", "Newstar", "Coala", "Orient", "Unionaire", "Vestel", "Smeg", "Miele",
        "Gorenje", "Telefunken", "Thomson", "Moulinex", "Tefal", "Philips", "Kenwood", "Braun",
        "Rowenta", "De'Longhi", "Dyson", "Black+Decker", "Sencor", "Sinbo", "Severin",
    ],
}


def seed_taxonomy(store) -> None:
    if not store.all("types"):
        for key, (dept, fr, ar) in BUILTIN_TYPES.items():
            store.insert("types", {"id": key, "key": key, "department": dept, "name_fr": fr,
                                   "name_ar": ar, "illustration": key, "builtin": True,
                                   "created_at": now()})
    if not store.all("brands"):
        for dept, names in BUILTIN_BRANDS.items():
            for name in names:
                store.insert("brands", {"id": new_id(), "name": name, "department": dept,
                                        "created_at": now()})


def types_by_key() -> dict[str, dict]:
    return {t["key"]: t for t in current_app.store.all("types")}


def type_exists(dept: str, key: str) -> bool:
    t = current_app.store.find_one("types", key=key)
    return bool(t and t["department"] == dept)


def ensure_brand(dept: str, name: str) -> None:
    name = name.strip()
    if not name:
        return
    if any(b["department"] == dept and b["name"].casefold() == name.casefold()
           for b in current_app.store.all("brands")):
        return
    current_app.store.insert("brands", {"id": new_id(), "name": name[:60], "department": dept,
                                        "created_at": now()})


def _public_type(t: dict, counts: dict[str, int] | None = None) -> dict:
    out = {k: t.get(k) for k in ("key", "department", "name_fr", "name_ar", "illustration", "builtin")}
    if counts is not None:
        out["products"] = counts.get(t["key"], 0)
    return out


def _names(body: dict):
    fr = str(body.get("name_fr", "")).strip()[:60]
    ar = str(body.get("name_ar", "")).strip()[:60]
    if not fr or not ar:
        raise ValueError("missing_fields")
    return fr, ar


# ---------------- types ----------------
@bp.get("/types")
def list_types():
    dept = request.args.get("department")
    items = [t for t in current_app.store.all("types") if not dept or t["department"] == dept]
    # built-ins in their natural order (T-shirt first), then custom types alphabetically
    items.sort(key=lambda t: (not t.get("builtin"), "" if t.get("builtin") else t["name_fr"].casefold()))
    counts: dict[str, int] = {}
    if g.get("user"):
        for p in current_app.store.all("products"):
            counts[p.get("kind")] = counts.get(p.get("kind"), 0) + 1
    return jsonify({"types": [_public_type(t, counts if g.get("user") else None) for t in items]})


@bp.post("/admin/types")
@login_required
def create_type():
    body = request.get_json(silent=True) or {}
    dept = body.get("department")
    if not _dept_ok(dept):
        return error("invalid_department")
    try:
        fr, ar = _names(body)
    except ValueError as e:
        return error(str(e))
    illu = body.get("illustration")
    if illu not in ILLUSTRATIONS:
        return error("invalid_illustration")
    if any(t["department"] == dept and t["name_fr"].casefold() == fr.casefold()
           for t in current_app.store.all("types")):
        return error("type_exists", 409)
    key = f"c{new_id()[:10]}"
    t = current_app.store.insert("types", {
        "id": key, "key": key, "department": dept, "name_fr": fr, "name_ar": ar,
        "illustration": illu, "builtin": False, "created_at": now(), "created_by": g.user["id"],
    })
    return jsonify({"type": _public_type(t)}), 201


@bp.patch("/admin/types/<key>")
@login_required
def update_type(key):
    t = current_app.store.find_one("types", key=key)
    if not t:
        return error("not_found", 404)
    body = request.get_json(silent=True) or {}
    changes = {}
    if "name_fr" in body or "name_ar" in body:
        try:
            changes["name_fr"], changes["name_ar"] = _names({**t, **body})
        except ValueError as e:
            return error(str(e))
    if "illustration" in body:
        if body["illustration"] not in ILLUSTRATIONS:
            return error("invalid_illustration")
        changes["illustration"] = body["illustration"]
    return jsonify({"type": _public_type(current_app.store.update("types", t["id"], changes))})


@bp.delete("/admin/types/<key>")
@login_required
def delete_type(key):
    t = current_app.store.find_one("types", key=key)
    if not t:
        return error("not_found", 404)
    if any(p.get("kind") == key for p in current_app.store.all("products")):
        return error("type_in_use", 409)
    current_app.store.delete("types", t["id"])
    return jsonify({"ok": True})


# ---------------- brands ----------------
@bp.get("/admin/brands")
@login_required
def list_brands():
    dept = request.args.get("department")
    items = [b for b in current_app.store.all("brands") if not dept or b["department"] == dept]
    items.sort(key=lambda b: b["name"].casefold())
    return jsonify({"brands": [{k: b[k] for k in ("id", "name", "department")} for b in items]})


@bp.post("/admin/brands")
@login_required
def create_brand():
    body = request.get_json(silent=True) or {}
    dept = body.get("department")
    name = str(body.get("name", "")).strip()[:60]
    if not _dept_ok(dept):
        return error("invalid_department")
    if not name:
        return error("missing_fields")
    if any(b["department"] == dept and b["name"].casefold() == name.casefold()
           for b in current_app.store.all("brands")):
        return error("brand_exists", 409)
    b = current_app.store.insert("brands", {"id": new_id(), "name": name, "department": dept,
                                            "created_at": now()})
    return jsonify({"brand": {k: b[k] for k in ("id", "name", "department")}}), 201


@bp.delete("/admin/brands/<bid>")
@login_required
def delete_brand(bid):
    # Products keep their brand text; this only removes the suggestion.
    if not current_app.store.delete("brands", bid):
        return error("not_found", 404)
    return jsonify({"ok": True})
