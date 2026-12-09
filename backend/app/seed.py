"""First-boot data: the bootstrap super-admin and a demo catalogue."""
from __future__ import annotations

import logging
import secrets

from .security import hash_password, new_id, now
from .taxonomy import seed_taxonomy

log = logging.getLogger("chicora")

DEMO_PRODUCTS = [
    # name_fr, name_ar, kind, category, condition, grade, price, old_price, palette, sizes, brand
    ("Robe fluide en lin", "فستان كتان خفيف", "dress", "women", "new", None, 129.0, None, "rose", ["S", "M", "L"], "Chicora"),
    ("Veste en jean vintage", "جاكيت جينز عتيق", "jacket", "men", "used", "very_good", 65.0, 140.0, "sky", ["M", "L"], "Levi's"),
    ("T-shirt coton bio", "تيشيرت قطن عضوي", "tshirt", "men", "new", None, 39.0, None, "sand", ["S", "M", "L", "XL"], "Chicora"),
    ("Sweat à capuche oversize", "هودي واسع", "hoodie", "women", "used", "like_new", 48.0, 95.0, "plum", ["M"], "Zara"),
    ("Jean droit taille haute", "جينز مستقيم بخصر عالٍ", "jeans", "women", "new", None, 89.0, None, "ink", ["36", "38", "40"], "Chicora"),
    ("Chemise à rayures", "قميص مخطط", "shirt", "men", "used", "good", 29.0, 70.0, "sky", ["L"], "Mango"),
    ("Sac cabas en cuir", "حقيبة جلدية", "bag", "accessories", "used", "very_good", 85.0, 220.0, "sand", [], "Vintage"),
    ("Baskets en toile", "حذاء رياضي قماشي", "shoes", "kids", "new", None, 59.0, None, "olive", ["30", "32", "34"], "Chicora"),
    ("Foulard en soie", "وشاح حريري", "scarf", "accessories", "new", None, 45.0, None, "rose", [], "Chicora"),
    ("Doudoune légère enfant", "سترة منفوخة للأطفال", "jacket", "kids", "used", "like_new", 42.0, 110.0, "olive", ["6A", "8A"], "Kiabi"),
]

DEMO_APPLIANCES = [
    # name_fr, name_ar, kind, category, condition, grade, price, old_price, palette, brand, warranty
    ("Réfrigérateur combiné 340 L", "ثلاجة مزدوجة 340 لتر", "fridge", "kitchen", "new", None, 1890.0, None, "steel", "Samsung", 24),
    ("Lave-linge 8 kg", "غسالة 8 كغ", "washer", "laundry", "used", "very_good", 690.0, 1450.0, "steel", "Bosch", 3),
    ("Cuisinière 4 feux avec four", "طباخة 4 مواقد مع فرن", "stove", "kitchen", "new", None, 980.0, None, "ink", "Condor", 12),
    ("Micro-ondes 25 L", "فرن ميكروويف 25 لتر", "microwave", "kitchen", "used", "like_new", 160.0, 320.0, "steel", "LG", 3),
    ("Climatiseur 12000 BTU", "مكيف 12000 وحدة", "aircon", "climate", "new", None, 1590.0, 1790.0, "sky", "Gree", 24),
    ("Aspirateur sans sac", "مكنسة كهربائية بدون كيس", "vacuum", "small", "used", "good", 120.0, 299.0, "plum", "Philips", None),
    ("Blender 1,5 L", "خلاط 1.5 لتر", "blender", "small", "new", None, 135.0, None, "olive", "Moulinex", 12),
]


def seed(store, config) -> None:
    seed_taxonomy(store)
    if not store.all("users"):
        password = config["BOOTSTRAP_ADMIN_PASSWORD"]
        if not password:
            password = secrets.token_urlsafe(12) + "9a"
            log.warning("No ADMIN_PASSWORD set. Generated bootstrap password for %s: %s",
                        config["BOOTSTRAP_ADMIN_EMAIL"], password)
        store.insert("users", {
            "id": new_id(), "email": config["BOOTSTRAP_ADMIN_EMAIL"].lower(), "name": "Super Admin",
            "role": "superadmin", "status": "active", "password_hash": hash_password(password),
            "session_version": secrets.token_hex(4), "created_at": now(),
            "created_by": None, "last_login_at": None,
        })

    if not store.all("products"):
        t = now()
        for i, (nfr, nar, kind, cat, cond, grade, price, old, pal, sizes, brand) in enumerate(DEMO_PRODUCTS):
            store.insert("products", {
                "id": new_id(), "name_fr": nfr, "name_ar": nar, "kind": kind, "category": cat,
                "condition": cond, "grade": grade, "price": price, "old_price": old,
                "palette": pal, "sizes": sizes, "brand": brand,
                "stock": 1 if cond == "used" else 12,
                "description_fr": (
                    "Pièce de seconde main contrôlée et nettoyée par l'équipe Chicora."
                    if cond == "used" else "Pièce neuve de la collection Chicora."),
                "description_ar": (
                    "قطعة مستعملة تم فحصها وتنظيفها من قبل فريق شيكورا."
                    if cond == "used" else "قطعة جديدة من مجموعة شيكورا."),
                "image_url": None, "active": True, "created_at": t - i * 3600, "created_by": None,
                "department": "fashion", "warranty_months": None,
            })
        for i, (nfr, nar, kind, cat, cond, grade, price, old, pal, brand, warranty) in enumerate(DEMO_APPLIANCES):
            store.insert("products", {
                "id": new_id(), "name_fr": nfr, "name_ar": nar, "kind": kind, "category": cat,
                "condition": cond, "grade": grade, "price": price, "old_price": old,
                "palette": pal, "sizes": [], "brand": brand, "department": "appliances",
                "warranty_months": warranty, "stock": 1 if cond == "used" else 4,
                "description_fr": (
                    "Appareil d'occasion testé et nettoyé par l'équipe Chicora."
                    if cond == "used" else "Appareil neuf, livré dans son emballage d'origine."),
                "description_ar": (
                    "جهاز مستعمل تم اختباره وتنظيفه من قبل فريق شيكورا."
                    if cond == "used" else "جهاز جديد يُسلَّم في علبته الأصلية."),
                "image_url": None, "active": True, "created_at": t - (i * 3600 + 1800), "created_by": None,
            })
