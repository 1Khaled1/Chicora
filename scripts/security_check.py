#!/usr/bin/env python3
"""Chicora security checks — black-box tests against a running instance.

    python scripts/security_check.py http://127.0.0.1:5055/            # local
    python scripts/security_check.py https://chicora-a3ee.onrender.com/  # live (read-only)

Read-only by default: safe to run against production. With --admin-email/--admin-password
(or ADMIN_EMAIL/ADMIN_PASSWORD env) it also logs in and checks session cookie flags and
upload validation. --allow-writes additionally places a test order (local use only).
Writes a JSON summary with --json for the PDF report. Exit code 1 if any check fails.
Standard library only.
"""
from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
import secrets
import sys
import time
import urllib.error
import urllib.request

RESULTS: list[dict] = []


def record(cat: str, name: str, ok: bool, detail: str = "", severity: str = "high") -> None:
    RESULTS.append({"category": cat, "check": name, "ok": bool(ok), "detail": detail,
                    "severity": severity})
    print(f"{'PASS' if ok else 'FAIL'}  [{cat}] {name}" + (f" — {detail}" if detail else ""))


class Client:
    def __init__(self, base: str):
        self.base = base.rstrip("/") + "/"
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar), NoRedirect())

    def req(self, method: str, path: str, body=None, headers=None, raw: bytes | None = None):
        h = {"User-Agent": "chicora-security-check"} | (headers or {})
        data = raw
        if body is not None:
            data = json.dumps(body).encode()
            h.setdefault("Content-Type", "application/json")
        url = path if path.startswith("http") else self.base + path.lstrip("/")
        r = urllib.request.Request(url, data=data, method=method, headers=h)
        try:
            with self.opener.open(r, timeout=60) as resp:
                return resp.status, dict(resp.headers), resp.read()
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), e.read()
        except (urllib.error.URLError, ConnectionError) as e:
            # the server may answer early (e.g. 413) and close the socket mid-upload
            return 0, {}, str(e).encode()

    def json(self, *a, **kw):
        s, h, b = self.req(*a, **kw)
        try:
            return s, h, json.loads(b or b"{}")
        except ValueError:
            return s, h, {}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **kw):  # we want to see redirects, not follow them
        return None


W = {"X-Chicora": "1"}  # the CSRF header a real browser session sends


def lower(h: dict) -> dict:
    return {k.lower(): v for k, v in h.items()}


def run(base: str, email: str | None, password: str | None, allow_writes: bool) -> None:
    c = Client(base)
    https = base.startswith("https://")

    # ---- 1. Transport & headers -------------------------------------------------------
    s, h, _ = c.req("GET", "/")
    h = lower(h)
    record("Headers", "Home page served", s == 200, f"HTTP {s}")
    csp = h.get("content-security-policy", "")
    record("Headers", "Content-Security-Policy restricts scripts to the site",
           "default-src 'self'" in csp and "script-src 'self'" in csp and "unsafe-eval" not in csp, csp[:90])
    record("Headers", "Clickjacking blocked (frame-ancestors 'none' + X-Frame-Options DENY)",
           "frame-ancestors 'none'" in csp and h.get("x-frame-options") == "DENY")
    record("Headers", "MIME sniffing disabled (X-Content-Type-Options: nosniff)",
           h.get("x-content-type-options") == "nosniff")
    record("Headers", "Referrer-Policy set", bool(h.get("referrer-policy")), h.get("referrer-policy", ""), "medium")
    record("Headers", "Cross-origin isolation headers (COOP + CORP same-origin)",
           h.get("cross-origin-opener-policy") == "same-origin" and h.get("cross-origin-resource-policy") == "same-origin",
           severity="low")
    record("Headers", "No third-party hosts in the CSP (fonts self-hosted)",
           "googleapis" not in csp and "gstatic" not in csp, severity="low")
    record("Headers", "Permissions-Policy blocks camera/microphone/geolocation",
           "camera=()" in h.get("permissions-policy", ""), severity="low")
    server = h.get("server", "")
    record("Headers", "Server header does not leak a version number",
           not any(ch.isdigit() for ch in server), server or "(none)", "low")
    if https:
        record("Transport", "HSTS enabled (Strict-Transport-Security)",
               "max-age=" in h.get("strict-transport-security", ""), h.get("strict-transport-security", ""))
        s2, h2, _ = c.req("GET", base.replace("https://", "http://"))
        loc = lower(h2).get("location", "")
        record("Transport", "Plain HTTP redirects to HTTPS", s2 in (301, 302, 307, 308) and loc.startswith("https://"),
               f"HTTP {s2} → {loc}")
    s, h, _ = c.req("GET", "/api/health")
    record("Headers", "API responses are not cached (Cache-Control: no-store)",
           lower(h).get("cache-control") == "no-store", severity="medium")

    # ---- 2. CSRF & CORS ---------------------------------------------------------------
    s, _, b = c.json("POST", "/api/auth/login", {"email": "x@x.tn", "password": "x"})
    record("CSRF", "State-changing request without the X-Chicora header is refused",
           s == 403 and b.get("error") == "csrf", f"HTTP {s}")
    s, _, _ = c.req("POST", "/api/orders", raw=b"customer=x", headers={"Content-Type": "application/x-www-form-urlencoded"})
    record("CSRF", "Classic cross-site form POST is refused", s == 403, f"HTTP {s}")
    s, h, _ = c.req("OPTIONS", "/api/auth/login", headers={"Origin": "https://evil.example",
                                                           "Access-Control-Request-Method": "POST",
                                                           "Access-Control-Request-Headers": "x-chicora"})
    s2, h2, _ = c.req("GET", "/api/products", headers={"Origin": "https://evil.example"})
    record("CORS", "No cross-origin access granted (no Access-Control-Allow-Origin)",
           "access-control-allow-origin" not in lower(h) and "access-control-allow-origin" not in lower(h2))

    # ---- 3. Access control ------------------------------------------------------------
    protected = [("GET", "/api/admin/products"), ("GET", "/api/admin/orders"), ("GET", "/api/admin/stats"),
                 ("GET", "/api/admins"), ("GET", "/api/admin/brands"), ("GET", "/api/admin/departments"),
                 ("POST", "/api/admin/products"), ("POST", "/api/admins"), ("POST", "/api/admin/uploads"),
                 ("POST", "/api/admin/departments"), ("DELETE", "/api/admin/products/x"),
                 ("PATCH", "/api/admin/orders/x"), ("POST", "/api/auth/change-password")]
    leaks = []
    for m, p in protected:
        s, _, _ = c.req(m, p, body={} if m != "GET" else None, headers=W)
        if s != 401:
            leaks.append(f"{m} {p} → {s}")
    record("Access control", f"All {len(protected)} backoffice endpoints require login (401)", not leaks, "; ".join(leaks))
    s, _, b = c.json("GET", "/api/auth/me")
    record("Access control", "Anonymous visitor has no session", s == 200 and b.get("user") is None)
    s, _, b = c.json("GET", "/api/products")
    blob = json.dumps(b)
    record("Data exposure", "Public catalogue leaks no internal fields",
           s == 200 and not any(k in blob for k in ("password_hash", "created_by", "session_version", "token_hash")))

    # ---- 4. Authentication --------------------------------------------------------------
    victim = f"nobody-{secrets.token_hex(4)}@example.tn"
    s, _, b = c.json("POST", "/api/auth/login", {"email": victim, "password": "Wrong-pass-123"}, headers=W)
    record("Authentication", "Unknown account gives the same generic error (no user enumeration)",
           s == 401 and b.get("error") == "invalid_credentials", f"HTTP {s} {b.get('error')}")
    codes = []
    for _ in range(6):
        s, _, b = c.json("POST", "/api/auth/login", {"email": victim, "password": "Wrong-pass-123"}, headers=W)
        codes.append(s)
    record("Authentication", "Brute force throttled after 5 failures (429)", codes[-1] == 429, f"codes {codes}")
    victim2 = f"nobody-{secrets.token_hex(4)}@example.tn"
    codes = [c.json("POST", "/api/auth/login", {"email": victim2, "password": "Wrong-pass-123"},
                    headers=W | {"X-Forwarded-For": f"198.51.100.{i}"})[0] for i in range(7)]
    record("Authentication", "Forged X-Forwarded-For cannot bypass the throttle", codes[-1] == 429, f"codes {codes}")
    s, _, b = c.json("GET", f"/api/auth/reset-password/check?token={secrets.token_urlsafe(32)}")
    record("Authentication", "Forged password-reset token refused", s == 400 and b.get("error") == "invalid_token")
    s, _, b = c.json("POST", "/api/auth/reset-password", {"token": "x" * 300, "password": "Abcdefgh12345"}, headers=W)
    record("Authentication", "Oversized reset token refused", s == 400)

    # ---- 5. Injection & input handling ------------------------------------------------
    payload = "<script>alert(1)</script>"
    s, h, body = c.req("GET", "/api/products?q=" + urllib.request.quote(payload))
    record("Injection", "Search input is never reflected as HTML (JSON only)",
           "application/json" in lower(h).get("content-type", "") and payload.encode() not in body)
    s, _, body = c.req("POST", "/api/orders", raw=b"{not json", headers=W | {"Content-Type": "application/json"})
    record("Error handling", "Malformed JSON → clean 4xx, no stack trace", 400 <= s < 500 and b"Traceback" not in body, f"HTTP {s}")
    s, _, body = c.req("GET", "/api/products/" + urllib.request.quote("' OR 1=1 --"))
    record("Injection", "SQL-style payload in an id → rejected, no error", s in (403, 404) and b"Traceback" not in body,
           "HTTP 404 from the app" if s == 404 else ("HTTP 403 — blocked earlier by the hosting firewall" if s == 403 else f"HTTP {s}"))
    s, _, b = c.json("POST", "/api/orders", {"customer": {"name": "x", "phone": "<img src=x>", "city": "x", "address": "x"},
                                             "items": [{"product_id": "x"}]}, headers=W)
    record("Injection", "Order form validates the phone number server-side", s == 400, f"HTTP {s} {b.get('error')}")
    s, _, _ = c.req("POST", "/api/orders", raw=b"{" + b'"a":"' + b"x" * (7 * 1024 * 1024) + b'"}',
                    headers=W | {"Content-Type": "application/json"})
    record("Input limits", "Oversized request body (7 MB) refused", s in (413, 0),
           "HTTP 413" if s == 413 else ("connection closed by server" if s == 0 else f"HTTP {s}"), "medium")

    # ---- 6. Files & path traversal ----------------------------------------------------
    bad = []
    for p in ["/uploads/..%2f..%2fapp%2fconfig.py", "/uploads/../../etc/passwd", "/%2e%2e/%2e%2e/etc/passwd",
              "/static/..%2f..%2fbackend%2fapp%2fconfig.py", "/.git/config", "/.env", "/backend/data/chicora.json",
              "/backend/app/config.py", "/render.yaml", "/Dockerfile", "/uploads/x.svg"]:
        s, h, body = c.req("GET", p)
        if any(m in body for m in (b"root:x:", b"[core]", b"password_hash", b"SECRET_KEY", b"FROM python")):
            bad.append(f"{p} → {s}")
    record("Files", "No source code, secrets, data or system files reachable (11 paths tried)", not bad, "; ".join(bad))
    s, h, _ = c.req("GET", "/uploads/" + "0" * 24 + ".png")
    record("Files", "Unknown upload → 404 JSON (no directory listing)", s == 404)

    # ---- 7. Authenticated checks (optional) -------------------------------------------
    if email and password:
        s, h, b = c.json("POST", "/api/auth/login", {"email": email, "password": password}, headers=W)
        record("Session", "Admin login works", s == 200, f"HTTP {s}")
        cookie = next((x for x in c.jar if x.name == "chicora_session"), None)
        raw = h.get("Set-Cookie") or h.get("set-cookie") or ""
        record("Session", "Session cookie is HttpOnly + SameSite=Lax",
               cookie is not None and "HttpOnly" in raw and "SameSite=Lax" in raw,
               "; ".join(x.strip() for x in raw.split(";")[1:]))  # flags only, never the cookie value
        if https:
            record("Session", "Session cookie is Secure (HTTPS only)", cookie is not None and cookie.secure)
        svg = b'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'
        boundary = "----chicora" + secrets.token_hex(6)
        form = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"x.png\"\r\n"
                f"Content-Type: image/png\r\n\r\n").encode() + svg + f"\r\n--{boundary}--\r\n".encode()
        s, _, b = c.json("POST", "/api/admin/uploads", raw=form, headers=W | {"Content-Type": f"multipart/form-data; boundary={boundary}"})
        record("Uploads", "SVG/script disguised as PNG is refused", s == 400 and b.get("error") == "invalid_image", f"HTTP {s}")
        s, _, b = c.json("POST", "/api/admin/products", {"name_fr": "x", "name_ar": "x", "price": 1, "stock": 1,
                                                       "condition": "new", "category": "women", "kind": "dress",
                                                       "images": ["javascript:alert(1)"]}, headers=W)
        record("Injection", "javascript: image URL refused", s == 400 and b.get("error") == "invalid_image_url")
        if allow_writes:
            s, _, b = c.json("GET", "/api/products")
            prod = next(p for p in b["products"] if p["stock"] > 1)
            s, _, b = c.json("POST", "/api/orders", {"customer": {"name": "Sec", "phone": "+216 22 000 000", "city": "T", "address": "A"},
                                                     "items": [{"product_id": prod["id"], "qty": 1, "size": (prod["sizes"] or [""])[0],
                                                                "price": 0.01, "unit_price": 0.01}]}, headers=W)
            record("Business logic", "Order price comes from the server, not the browser",
                   s == 201 and b["order"]["total"] == prod["price"], f"total {b.get('order', {}).get('total')} vs {prod['price']}")
            order = {"customer": {"name": "Sec", "phone": "+216 22 000 000", "city": "T", "address": "A"},
                     "items": [{"product_id": prod["id"], "qty": 1, "size": (prod["sizes"] or [""])[0]}]}
            codes = [c.json("POST", "/api/orders", order, headers=W)[0] for _ in range(6)]
            record("Abuse", "Order flooding limited per visitor (429)", codes[-1] == 429, f"codes {codes}", "medium")
        c.json("POST", "/api/auth/logout", {}, headers=W)
        s, _, b = c.json("GET", "/api/admin/stats")
        record("Session", "Logout ends the session", s == 401)
    else:
        record("Session", "Authenticated checks skipped (no credentials given)", True, "read-only run", "info")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("base")
    ap.add_argument("--admin-email", default=os.environ.get("ADMIN_EMAIL"))
    ap.add_argument("--admin-password", default=os.environ.get("ADMIN_PASSWORD"))
    ap.add_argument("--allow-writes", action="store_true")
    ap.add_argument("--json")
    a = ap.parse_args()
    started = time.time()
    run(a.base, a.admin_email, a.admin_password, a.allow_writes)
    failed = [r for r in RESULTS if not r["ok"]]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} security checks passed in {time.time() - started:.1f}s")
    if a.json:
        with open(a.json, "w") as f:
            json.dump({"target": a.base, "results": RESULTS, "when": time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())}, f, indent=1)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
