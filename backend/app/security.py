from __future__ import annotations

import hashlib
import re
import secrets
import threading
import time
from functools import wraps

from flask import current_app, g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,24}$")
ROLES = ("superadmin", "admin")


def now() -> int:
    return int(time.time())


def new_id() -> str:
    return secrets.token_hex(8)


def hash_password(pw: str) -> str:
    return generate_password_hash(pw, method="scrypt")


def verify_password(pw_hash: str, pw: str) -> bool:
    try:
        return check_password_hash(pw_hash, pw)
    except (ValueError, TypeError):
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def password_problem(pw: object) -> str | None:
    """Returns an error code, or None when the password is acceptable."""
    if not isinstance(pw, str) or len(pw) < 10:
        return "password_too_short"
    if len(pw) > 128:
        return "password_too_long"
    if not (re.search(r"[A-Za-z]", pw) and re.search(r"\d", pw)):
        return "password_too_weak"
    return None


def error(code: str, status: int = 400):
    return jsonify({"error": code}), status


def public_user(u: dict) -> dict:
    return {k: u.get(k) for k in ("id", "email", "name", "role", "status", "created_at", "last_login_at")}


# --- login throttling (per IP + email, in memory; fine for one instance) ---------
class LoginThrottle:
    def __init__(self, max_failures: int = 5, window: int = 300):
        self.max, self.window = max_failures, window
        self._fails: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _key(self, ip: str, email: str) -> str:
        return f"{ip}|{email.lower()}"

    def blocked(self, ip: str, email: str) -> bool:
        cutoff = time.time() - self.window
        with self._lock:
            fails = [t for t in self._fails.get(self._key(ip, email), []) if t > cutoff]
            self._fails[self._key(ip, email)] = fails
            return len(fails) >= self.max

    def fail(self, ip: str, email: str) -> None:
        with self._lock:
            self._fails.setdefault(self._key(ip, email), []).append(time.time())

    def reset(self, ip: str, email: str) -> None:
        with self._lock:
            self._fails.pop(self._key(ip, email), None)


throttle = LoginThrottle()


class RateLimit:
    """Sliding-window counter per key (in memory; one gunicorn worker in Phase 1)."""

    def __init__(self, limit: int, window: int):
        self.limit, self.window = limit, window
        self._hits: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def exceeded(self, key: str) -> bool:
        cutoff = time.time() - self.window
        with self._lock:
            hits = [t for t in self._hits.get(key, []) if t > cutoff]
            self._hits[key] = hits
            return len(hits) >= self.limit

    def hit(self, key: str) -> None:
        with self._lock:
            self._hits.setdefault(key, []).append(time.time())

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


# Password spraying: many emails from one address. 20 failed logins / 5 min per IP.
login_ip_limit = RateLimit(20, 300)
# Fake-order flooding: 5 orders / 10 min per IP is plenty for a real customer.
order_limit = RateLimit(5, 600)


def client_ip() -> str:
    # 1) CLIENT_IP_HEADER (e.g. CF-Connecting-IP): the edge proxy overwrites it, so a client
    #    cannot forge it — only enabled when every request passes through that proxy.
    # 2) Otherwise ProxyFix(x_for=PROXY_HOPS) already put the proxy-verified address in
    #    remote_addr. Never read the first X-Forwarded-For entries: the client writes them.
    header = current_app.config.get("CLIENT_IP_HEADER")
    if header:
        value = request.headers.get(header, "").strip()
        if value:
            return value
    return request.remote_addr or "?"


# --- session -> current user ---------------------------------------------------
def load_current_user():
    g.user = None
    uid = session.get("uid")
    if not uid:
        return
    user = current_app.store.get("users", uid)
    # A suspended account or a changed password (session version bump) kills live sessions.
    if not user or user.get("status") != "active" or user.get("session_version") != session.get("sv"):
        session.clear()
        return
    g.user = user


def login_required(fn):
    @wraps(fn)
    def wrapper(*a, **kw):
        if not g.get("user"):
            return error("unauthorized", 401)
        return fn(*a, **kw)
    return wrapper


def superadmin_required(fn):
    @wraps(fn)
    @login_required
    def wrapper(*a, **kw):
        if g.user.get("role") != "superadmin":
            return error("forbidden", 403)
        return fn(*a, **kw)
    return wrapper


def csrf_guard():
    """State-changing API calls must carry a custom header. Browsers cannot add one to a
    cross-site request without a CORS preflight, which this API never grants."""
    if request.method in ("POST", "PUT", "PATCH", "DELETE") and request.path.startswith("/api/"):
        if request.headers.get("X-Chicora") != "1":
            return error("csrf", 403)
    return None


def security_headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    # Isolate the window from cross-origin popups and stop other sites embedding our files.
    # (No COEP: it would block product photos linked from other https sites.)
    resp.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    resp.headers.setdefault("Cross-Origin-Resource-Policy", "same-origin")
    resp.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "  # inline style values (colours, swatches); no scripts
        "font-src 'self'; "
        "img-src 'self' data: https:; "
        "connect-src 'self'; "
        "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    )
    if request.is_secure or request.headers.get("X-Forwarded-Proto") == "https":
        resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.path.startswith("/api/"):
        resp.headers.setdefault("Cache-Control", "no-store")
    return resp
