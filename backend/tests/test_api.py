import json
import re
import pytest

from app import create_app
from app.orders import track_limit
from app.security import login_ip_limit, order_limit, throttle

H = {"X-Chicora": "1"}
ADMIN = ("boss@chicora.tn", "SuperSecret123")


@pytest.fixture()
def app(tmp_path):
    throttle._fails.clear()
    login_ip_limit.clear()
    order_limit.clear()
    track_limit.clear()
    return create_app({
        "DATA_DIR": tmp_path, "TESTING": True, "SESSION_COOKIE_SECURE": False,
        "BOOTSTRAP_ADMIN_EMAIL": ADMIN[0], "BOOTSTRAP_ADMIN_PASSWORD": ADMIN[1],
    })


@pytest.fixture()
def client(app):
    return app.test_client()


def login(c, email=ADMIN[0], pw=ADMIN[1]):
    return c.post("/api/auth/login", json={"email": email, "password": pw}, headers=H)


def test_health_and_catalogue(client):
    assert client.get("/api/health").json["status"] == "ok"
    products = client.get("/api/products").json["products"]
    assert len(products) == 21  # 8 clothes + 7 appliances + 6 accessories
    used = client.get("/api/products?condition=used").json["products"]
    assert used and all(p["condition"] == "used" for p in used)


def test_csrf_header_required(client):
    r = client.post("/api/auth/login", json={"email": ADMIN[0], "password": ADMIN[1]})
    assert r.status_code == 403


def test_login_logout(client):
    assert login(client, pw="wrong-password1").status_code == 401
    r = login(client)
    assert r.status_code == 200 and r.json["user"]["role"] == "superadmin"
    assert "password_hash" not in r.json["user"]
    assert client.get("/api/auth/me").json["user"]["email"] == ADMIN[0]
    client.post("/api/auth/logout", headers=H)
    assert client.get("/api/auth/me").json["user"] is None


def test_login_throttle(client):
    for _ in range(5):
        login(client, pw="nope-nope-1")
    assert login(client).status_code == 429


def test_admin_lifecycle(app, client):
    login(client)
    r = client.post("/api/admins", json={"email": "Ana@Chicora.tn", "name": "Ana",
                                         "password": "weak"}, headers=H)
    assert r.json["error"] == "password_too_short"
    r = client.post("/api/admins", json={"email": "ana@chicora.tn", "name": "Ana",
                                         "password": "AnaPassword1"}, headers=H)
    assert r.status_code == 201
    aid = r.json["admin"]["id"]

    other = app.test_client()
    assert login(other, "ana@chicora.tn", "AnaPassword1").status_code == 200
    # plain admin cannot manage admins
    assert other.get("/api/admins").status_code == 403

    # suspend kills the live session and blocks login
    assert client.post(f"/api/admins/{aid}/suspend", headers=H).json["admin"]["status"] == "suspended"
    assert other.get("/api/auth/me").json["user"] is None
    assert login(other, "ana@chicora.tn", "AnaPassword1").json["error"] == "account_suspended"
    client.post(f"/api/admins/{aid}/activate", headers=H)

    # reset link flow
    path = client.post(f"/api/admins/{aid}/reset-password", headers=H).json["reset_path"]
    token = path.split("token=")[1]
    assert client.get(f"/api/auth/reset-password/check?token={token}").json["email"] == "ana@chicora.tn"
    assert other.post("/api/auth/reset-password", json={"token": token, "password": "NewPassw0rd99"},
                      headers=H).status_code == 200
    # token is single-use
    assert other.post("/api/auth/reset-password", json={"token": token, "password": "NewPassw0rd99"},
                      headers=H).status_code == 400
    assert login(other, "ana@chicora.tn", "NewPassw0rd99").status_code == 200


def test_cannot_suspend_self(client):
    me = login(client).json["user"]
    assert client.post(f"/api/admins/{me['id']}/suspend", headers=H).status_code == 400


def test_product_crud_and_order(client):
    assert client.post("/api/admin/products", json={}, headers=H).status_code == 401
    login(client)
    body = {"name_fr": "Pull", "name_ar": "كنزة", "price": 50, "stock": 2, "condition": "used",
            "grade": "good", "category": "men", "kind": "hoodie", "sizes": "M, L"}
    r = client.post("/api/admin/products", json=body, headers=H)
    assert r.status_code == 201
    pid = r.json["product"]["id"]
    assert r.json["product"]["sizes"] == ["M", "L"]

    anon = client.application.test_client()
    order = {"customer": {"name": "Sami", "phone": "+216 22 333 444", "city": "Tunis",
                          "address": "Rue 1"},
             "items": [{"product_id": pid, "size": "M", "qty": 2, "price": 0.01}]}
    r = anon.post("/api/orders", json=order, headers=H)
    assert r.status_code == 201 and r.json["order"]["total"] == 100.0  # client price ignored
    assert anon.post("/api/orders", json=order, headers=H).json["error"] == "out_of_stock"
    assert client.get("/api/admin/stats").json["orders"] == 1
    assert client.delete(f"/api/admin/products/{pid}", headers=H).status_code == 200


def test_spa_fallback_and_headers(client):
    r = client.get("/api/nope")
    assert r.status_code == 404 and r.json["error"] == "not_found"
    r = client.get("/api/health")
    assert r.headers["X-Frame-Options"] == "DENY"
    assert "default-src 'self'" in r.headers["Content-Security-Policy"]


def test_root_serves_spa_or_build_hint(client):
    assert client.get("/").status_code in (200, 503)
    assert client.get("/admin/whatever").status_code in (200, 503)


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def test_photo_upload_flow(client):
    import io
    up = lambda data, name="a.png": client.post(
        "/api/admin/uploads", data={"file": (io.BytesIO(data), name)},
        headers=H, content_type="multipart/form-data")
    assert up(PNG).status_code == 401
    login(client)
    assert up(b"<svg onload=alert(1)>", "x.png").json["error"] == "invalid_image"
    assert up(b"GIF89a" + b"\x00" * 20).json["error"] == "invalid_image"
    r = up(PNG, "../../evil.php")
    assert r.status_code == 201
    url = r.json["url"]
    assert url.startswith("/uploads/") and url.endswith(".png")
    got = client.get(url)
    assert got.status_code == 200 and got.data == PNG and got.mimetype == "image/png"
    for probe in ("/uploads/..%2Fchicora.json", "/uploads/../chicora.json", "/uploads/x.svg"):
        r = client.get(probe)
        assert b"password_hash" not in r.data and r.mimetype != "image/svg+xml"

    body = {"name_fr": "Pull", "name_ar": "كنزة", "price": 50, "stock": 1, "condition": "new",
            "category": "men", "kind": "hoodie", "image_url": url}
    pid = client.post("/api/admin/products", json=body, headers=H).json["product"]["id"]
    assert client.post("/api/admin/products", json={**body, "image_url": "/uploads/../x.png"},
                       headers=H).json["error"] == "invalid_image_url"
    # replacing the photo with an external URL deletes the orphaned upload
    client.put(f"/api/admin/products/{pid}", json={"image_url": "https://example.com/a.jpg"}, headers=H)
    assert client.get(url).status_code == 404


def test_upload_too_large(client):
    import io
    login(client)
    big = PNG + b"\x00" * (5 * 1024 * 1024)
    r = client.post("/api/admin/uploads", data={"file": (io.BytesIO(big), "b.png")},
                    headers=H, content_type="multipart/form-data")
    assert r.status_code == 413


def test_shoe_sizes_kept_in_full(client):
    login(client)
    shoes = [str(n) for n in range(20, 49)]
    body = {"name_fr": "Baskets", "name_ar": "حذاء", "price": 60, "stock": 3, "condition": "new",
            "category": "kids", "kind": "shoes", "sizes": shoes + ["20", " "]}
    r = client.post("/api/admin/products", json=body, headers=H)
    assert r.status_code == 201 and r.json["product"]["sizes"] == shoes  # 29 sizes, no dupes/blanks


def test_appliances_department(client):
    all_ = client.get("/api/products").json["products"]
    apps = client.get("/api/products?department=appliances").json["products"]
    assert len(all_) == 21 and len(apps) == 7
    assert all(p["department"] == "appliances" and p["sizes"] == [] for p in apps)
    assert client.get("/api/products?department=appliances&category=laundry").json["products"]

    login(client)
    base = {"department": "appliances", "name_fr": "Four", "name_ar": "فرن", "price": 300,
            "stock": 1, "condition": "used", "grade": "good", "kind": "stove",
            "category": "kitchen", "sizes": ["M"], "warranty_months": "6",
            "description_fr": "Testé.", "image_url": "https://example.com/f.jpg"}
    r = client.post("/api/admin/products", json=base, headers=H)
    assert r.status_code == 201
    p = r.json["product"]
    assert p["sizes"] == [] and p["warranty_months"] == 6 and p["department"] == "appliances"
    # a fashion category/type is refused in the appliances department and vice versa
    assert client.post("/api/admin/products", json={**base, "category": "women"},
                       headers=H).json["error"] == "invalid_category"
    assert client.post("/api/admin/products", json={**base, "department": "fashion"},
                       headers=H).json["error"] == "invalid_category"
    assert client.post("/api/admin/products", json={**base, "department": "food"},
                       headers=H).json["error"] == "invalid_department"
    admin_list = client.get("/api/admin/products?department=fashion").json["products"]
    assert admin_list and all(x["department"] == "fashion" for x in admin_list)
    stats = client.get("/api/admin/stats").json
    assert stats["departments"] == {"fashion": 8, "appliances": 8, "accessories": 6}


def test_custom_types_and_brands(client):
    types = client.get("/api/types?department=fashion").json["types"]
    assert any(t["key"] == "shoes" and t["name_ar"] for t in types)
    login(client)
    new = {"department": "fashion", "name_fr": "Sandales", "name_ar": "صنادل", "illustration": "shoes"}
    r = client.post("/api/admin/types", json=new, headers=H)
    assert r.status_code == 201
    key = r.json["type"]["key"]
    assert client.post("/api/admin/types", json=new, headers=H).json["error"] == "type_exists"
    assert client.post("/api/admin/types", json={**new, "name_fr": "X", "illustration": "rocket"},
                       headers=H).json["error"] == "invalid_illustration"

    body = {"department": "fashion", "name_fr": "Sandales cuir", "name_ar": "صنادل", "price": 70,
            "stock": 2, "condition": "new", "category": "women", "kind": key, "brand": "Birkenstock"}
    p = client.post("/api/admin/products", json=body, headers=H).json["product"]
    pub = client.get(f"/api/products/{p['id']}").json["product"]
    assert pub["kind_label_fr"] == "Sandales" and pub["illustration"] == "shoes"
    # unknown brand was added to the suggestions; well-known brands are pre-filled
    brands = [b["name"] for b in client.get("/api/admin/brands?department=fashion").json["brands"]]
    assert "Birkenstock" in brands and "Nike" in brands and "Chanel" in brands
    app_brands = [b["name"] for b in client.get("/api/admin/brands?department=appliances").json["brands"]]
    assert "Samsung" in app_brands and "Nike" not in app_brands
    # a fashion type cannot be used in the appliances department
    assert client.post("/api/admin/products", json={**body, "department": "appliances",
                       "category": "kitchen"}, headers=H).json["error"] == "invalid_kind"
    # a type in use cannot be deleted; once unused it can
    assert client.delete(f"/api/admin/types/{key}", headers=H).json["error"] == "type_in_use"
    client.delete(f"/api/admin/products/{p['id']}", headers=H)
    assert client.delete(f"/api/admin/types/{key}", headers=H).status_code == 200

    r = client.post("/api/admin/brands", json={"department": "appliances", "name": "Haier"}, headers=H)
    assert r.json["error"] == "brand_exists"
    bid = client.post("/api/admin/brands", json={"department": "appliances", "name": "Starlight"},
                      headers=H).json["brand"]["id"]
    assert client.delete(f"/api/admin/brands/{bid}", headers=H).status_code == 200
    # anonymous visitors cannot manage types or brands
    client.post("/api/auth/logout", headers=H)
    assert client.post("/api/admin/types", json=new, headers=H).status_code == 401
    assert client.get("/api/admin/brands").status_code == 401


def test_accessories_new_only(client):
    acc = client.get("/api/products?department=accessories").json["products"]
    assert len(acc) == 6 and all(p["condition"] == "new" for p in acc)
    login(client)
    body = {"department": "accessories", "name_fr": "Montre", "name_ar": "ساعة", "price": 99,
            "stock": 2, "category": "unisex", "kind": "watch", "brand": "Swatch"}
    r = client.post("/api/admin/products", json={**body, "condition": "used", "grade": "good"}, headers=H)
    assert r.json["error"] == "new_only"
    p = client.post("/api/admin/products", json=body, headers=H).json["product"]
    assert p["condition"] == "new" and p["grade"] is None
    assert client.put(f"/api/admin/products/{p['id']}", json={"condition": "used"},
                      headers=H).json["error"] == "new_only"
    # bags moved from clothes to accessories
    assert client.post("/api/admin/products", json={**body, "department": "fashion", "category": "women",
                       "kind": "bag", "condition": "new"}, headers=H).json["error"] == "invalid_kind"
    brands = [b["name"] for b in client.get("/api/admin/brands?department=accessories").json["brands"]]
    assert "Ray-Ban" in brands and "Pandora" in brands


def test_departments_are_managed_from_backoffice(client):
    pub = client.get("/api/departments").json["departments"]
    assert [d["key"] for d in pub] == ["fashion", "appliances", "accessories"]
    acc = pub[2]
    assert acc["new_only"] and [c["key"] for c in acc["categories"]] == ["women", "men", "kids", "unisex"]

    login(client)
    new = {"name_fr": "Maison & Déco", "name_ar": "منزل وديكور", "icon": "home",
           "illustration": "other", "palette": "olive", "new_only": True, "has_sizes": False,
           "has_warranty": False, "description_fr": "Linge, déco.", "category_fr": "Linge de maison",
           "category_ar": "مفروشات"}
    r = client.post("/api/admin/departments", json=new, headers=H)
    assert r.status_code == 201
    d = r.json["department"]
    assert d["key"] == "maison-deco" and [c["key"] for c in d["categories"]] == ["linge-de-maison"]
    assert client.post("/api/admin/departments", json=new, headers=H).json["error"] == "department_exists"
    assert client.post("/api/admin/departments", json={**new, "name_fr": "X", "icon": "rocket"},
                       headers=H).json["error"] == "invalid_icon"

    # it starts with one generic type, and new categories can be added
    types = client.get("/api/types?department=maison-deco").json["types"]
    assert len(types) == 1 and types[0]["name_fr"] == "Article"
    cid = client.post("/api/admin/departments/maison-deco/categories",
                      json={"name_fr": "Décoration", "name_ar": "ديكور"}, headers=H).json["category"]["id"]

    # products follow the department rules: new only, no sizes, no warranty
    body = {"department": "maison-deco", "name_fr": "Housse", "name_ar": "غطاء", "price": 40,
            "stock": 3, "category": "decoration", "kind": types[0]["key"], "sizes": ["M"],
            "warranty_months": 12, "brand": "Maison Tunis"}
    assert client.post("/api/admin/products", json={**body, "condition": "used"},
                       headers=H).json["error"] == "new_only"
    p = client.post("/api/admin/products", json=body, headers=H).json["product"]
    assert p["condition"] == "new" and p["sizes"] == [] and p["warranty_months"] is None
    pub_p = client.get(f"/api/products/{p['id']}").json["product"]
    assert pub_p["category_label_fr"] == "Décoration"
    assert client.get("/api/products?department=maison-deco").json["products"]

    # in-use category/department cannot be deleted; hiding a department hides its products
    assert client.delete(f"/api/admin/categories/{cid}", headers=H).json["error"] == "category_in_use"
    assert client.delete("/api/admin/departments/maison-deco", headers=H).json["error"] == "department_in_use"
    client.patch("/api/admin/departments/maison-deco", json={"active": False}, headers=H)
    assert "maison-deco" not in [d["key"] for d in client.get("/api/departments").json["departments"]]
    assert client.get(f"/api/products/{p['id']}").status_code == 404
    admin_all = client.get("/api/admin/departments").json["departments"]
    assert any(d["key"] == "maison-deco" and d["products"] == 1 for d in admin_all)

    # reorder: move the new department up one place
    client.patch("/api/admin/departments/maison-deco", json={"move": -1, "active": True}, headers=H)
    order = [d["key"] for d in client.get("/api/departments").json["departments"]]
    assert order == ["fashion", "appliances", "maison-deco", "accessories"]

    # once empty it can be deleted, with its categories, types and brands
    client.delete(f"/api/admin/products/{p['id']}", headers=H)
    assert client.delete("/api/admin/departments/maison-deco", headers=H).status_code == 200
    assert client.get("/api/types?department=maison-deco").json["types"] == []


def test_several_photos(client):
    import io
    login(client)
    up = lambda: client.post("/api/admin/uploads", data={"file": (io.BytesIO(PNG), "a.png")},
                             headers=H, content_type="multipart/form-data").json["url"]
    a, b = up(), up()
    body = {"name_fr": "Robe", "name_ar": "فستان", "price": 50, "stock": 1, "condition": "new",
            "category": "women", "kind": "dress", "images": [a, "https://example.com/x.jpg", b, a]}
    p = client.post("/api/admin/products", json=body, headers=H).json["product"]
    assert p["images"] == [a, "https://example.com/x.jpg", b]  # duplicates dropped, order kept
    assert p["image_url"] == a
    pub = client.get(f"/api/products/{p['id']}").json["product"]
    assert pub["images"] == p["images"]
    assert client.post("/api/admin/products", json={**body, "images": ["javascript:alert(1)"]},
                       headers=H).json["error"] == "invalid_image_url"
    assert client.post("/api/admin/products", json={**body, "images": ["https://e.com/1.jpg"] * 2 + [
        f"https://e.com/{i}.jpg" for i in range(8)]}, headers=H).json["error"] == "invalid_images"
    # reorder (b becomes the main photo) and drop a: a's file is deleted, b's is kept
    r = client.put(f"/api/admin/products/{p['id']}", json={"images": [b]}, headers=H).json["product"]
    assert r["image_url"] == b
    assert client.get(a).status_code == 404 and client.get(b).status_code == 200
    # older clients that only send image_url still work
    r = client.put(f"/api/admin/products/{p['id']}", json={"image_url": "https://example.com/y.jpg"},
                   headers=H).json["product"]
    assert r["images"] == ["https://example.com/y.jpg"] and client.get(b).status_code == 404
    seeded = [x for x in client.get("/api/products").json["products"] if x["name_fr"] == "Robe fluide en lin"]
    assert seeded and seeded[0]["images"] == []  # demo items: no photo → SVG drawing


def test_forged_forwarded_for_does_not_bypass_throttle(client):
    # The attacker writes a new fake address each time; the hosting proxy appends the real
    # one ("fake, real"), exactly as Render does. The limit must follow the real address.
    codes = [client.post("/api/auth/login", json={"email": ADMIN[0], "password": "nope-nope-1"},
                         headers={**H, "X-Forwarded-For": f"10.0.0.{i}, 203.0.113.9"}).status_code
             for i in range(7)]
    assert codes[-1] == 429, codes


def test_password_spraying_limited_per_ip(client):
    codes = [client.post("/api/auth/login", json={"email": f"user{i}@x.tn", "password": "nope-nope-1"},
                         headers=H).status_code for i in range(22)]
    assert codes[:20] == [401] * 20 and codes[-1] == 429


def test_order_flood_limited(client):
    pid = next(p for p in client.get("/api/products").json["products"] if p["stock"] >= 10)["id"]
    order = {"customer": {"name": "A", "phone": "+216 22 333 444", "city": "T", "address": "R"},
             "items": [{"product_id": pid, "size": "", "qty": 1}]}
    sizes = next(p for p in client.get("/api/products").json["products"] if p["id"] == pid)["sizes"]
    order["items"][0]["size"] = sizes[0] if sizes else ""
    codes = [client.post("/api/orders", json=order, headers=H).status_code for _ in range(6)]
    assert codes[:5] == [201] * 5 and codes[5] == 429


def test_client_ip_header_when_configured(tmp_path):
    # behind Cloudflare the edge overwrites CF-Connecting-IP: forged XFF entries change nothing
    app = create_app({"DATA_DIR": tmp_path, "TESTING": True, "SESSION_COOKIE_SECURE": False,
                      "BOOTSTRAP_ADMIN_EMAIL": ADMIN[0], "BOOTSTRAP_ADMIN_PASSWORD": ADMIN[1],
                      "CLIENT_IP_HEADER": "CF-Connecting-IP"})
    c = app.test_client()
    codes = [c.post("/api/auth/login", json={"email": "z@x.tn", "password": "nope-nope-1"},
                    headers={**H, "CF-Connecting-IP": "198.51.100.7",
                             "X-Forwarded-For": f"10.9.9.{i}, 172.16.0.{i}"}).status_code
             for i in range(6)]
    assert codes[-1] == 429, codes


def _place_order(client, qty=1, phone="+216 22 333 444"):
    p = next(x for x in client.get("/api/products").json["products"] if x["stock"] >= 5)
    order = {"customer": {"name": "Sami Ben Ali", "phone": phone, "city": "Sousse",
                          "address": "12 rue de Marseille, appt 3", "note": "Sonner deux fois"},
             "items": [{"product_id": p["id"], "size": (p["sizes"] or [""])[0], "qty": qty}]}
    r = client.post("/api/orders", json=order, headers=H)
    assert r.status_code == 201, r.json
    return r.json["order"], p


def test_order_details_statuses_and_tracking(client):
    placed, prod = _place_order(client, qty=2)
    assert re.match(r"^CH-\d{6}-[A-Z0-9]{4}$", placed["number"])
    assert client.get("/api/admin/orders").status_code == 401
    login(client)

    # the admin finds it by number, name or phone, and sees every detail
    for q in (placed["number"], "ben ali", "22333"):
        found = client.get(f"/api/admin/orders?q={q}").json["orders"]
        assert [o["number"] for o in found] == [placed["number"]], q
    o = client.get(f"/api/admin/orders/{placed['id']}").json["order"]
    assert o["customer"]["address"] == "12 rue de Marseille, appt 3" and o["customer_note"] == "Sonner deux fois"
    assert o["items"][0]["qty"] == 2 and o["status"] == "pending" and len(o["history"]) == 1
    assert client.get("/api/admin/orders?status=to_process").json["counts"]["pending"] == 1

    # the delivery steps, each one recorded with who and when
    for st in ("confirmed", "preparing", "handed_over"):
        r = client.patch(f"/api/admin/orders/{placed['id']}", json={"status": st}, headers=H)
        assert r.status_code == 200 and r.json["order"]["status"] == st
    r = client.patch(f"/api/admin/orders/{placed['id']}", json={"status": "tracking_available"}, headers=H)
    assert r.json["error"] == "tracking_required"
    r = client.patch(f"/api/admin/orders/{placed['id']}", json={
        "status": "tracking_available", "carrier": "Rapid-Poste", "tracking_number": "RR123456789TN",
        "internal_note": "Colis fragile"}, headers=H)
    o = r.json["order"]
    assert o["status"] == "tracking_available" and o["tracking_number"] == "RR123456789TN"
    assert [h["status"] for h in o["history"]] == ["pending", "confirmed", "preparing", "handed_over", "tracking_available"]
    assert o["history"][-1]["by"] == "Super Admin"
    assert client.patch(f"/api/admin/orders/{placed['id']}", json={"status": "shipped"}, headers=H).json["error"] == "invalid_status"
    for st in ("in_delivery", "delivered"):
        client.patch(f"/api/admin/orders/{placed['id']}", json={"status": st}, headers=H)

    # the customer follows the order with number + phone (no address, no internal note)
    client.post("/api/auth/logout", headers=H)
    r = client.post("/api/orders/track", json={"number": placed["number"].lower(), "phone": "22 333 444"}, headers=H)
    t = r.json["order"]
    assert r.status_code == 200 and t["status"] == "delivered" and t["tracking_number"] == "RR123456789TN"
    assert "address" not in json.dumps(t) and "Colis fragile" not in json.dumps(t)
    assert client.post("/api/orders/track", json={"number": placed["number"], "phone": "99 999 999"},
                       headers=H).json["error"] == "order_not_found"


def test_cancel_restocks_and_is_final(client):
    placed, prod = _place_order(client, qty=3)
    stock_after_order = client.get(f"/api/products/{prod['id']}").json["product"]["stock"]
    assert stock_after_order == prod["stock"] - 3
    login(client)
    client.patch(f"/api/admin/orders/{placed['id']}", json={"status": "cancelled"}, headers=H)
    assert client.get(f"/api/products/{prod['id']}").json["product"]["stock"] == prod["stock"]
    assert client.patch(f"/api/admin/orders/{placed['id']}", json={"status": "confirmed"},
                        headers=H).json["error"] == "order_closed"


def test_order_lookup_is_rate_limited(client):
    codes = [client.post("/api/orders/track", json={"number": f"CH-261214-AAA{i % 10}", "phone": "22333444"},
                         headers=H).status_code for i in range(16)]
    assert codes[:15] == [404] * 15 and codes[15] == 429


def test_legacy_order_statuses_are_mapped(app, client):
    app.store.insert("orders", {"id": "old1", "number": "CH-000001", "status": "shipped", "created_at": 1,
                                "customer": {"name": "A", "phone": "+216 1", "city": "T", "address": "R"},
                                "items": [], "total": 0})
    login(client)
    o = client.get("/api/admin/orders/old1").json["order"]
    assert o["status"] == "handed_over" and [h["status"] for h in o["history"]] == ["pending", "handed_over"]
