"""First-boot data: the bootstrap super-admin and a demo catalogue."""
from __future__ import annotations

import logging
import secrets

from .security import hash_password, new_id, now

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


def seed(store, config) -> None:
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
            })
