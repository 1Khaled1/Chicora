from __future__ import annotations

import secrets

from flask import Blueprint, current_app, g, jsonify, request, session

from .security import (
    client_ip, error, hash_password, hash_token, login_required, now,
    login_ip_limit, password_problem, public_user, throttle, verify_password,
)

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

_DUMMY_HASH = hash_password("timing-equaliser-0")


@bp.post("/login")
def login():
    body = request.get_json(silent=True) or {}
    email = str(body.get("email", "")).strip().lower()[:254]
    password = str(body.get("password", ""))[:256]
    ip = client_ip()
    if not email or not password:
        return error("missing_fields")
    if throttle.blocked(ip, email) or login_ip_limit.exceeded(ip):
        return error("too_many_attempts", 429)

    store = current_app.store
    user = store.find_one("users", email=email)
    ok = verify_password(user["password_hash"] if user else _DUMMY_HASH, password)
    if not user or not ok:
        throttle.fail(ip, email)
        login_ip_limit.hit(ip)
        return error("invalid_credentials", 401)
    if user.get("status") != "active":
        # Only revealed after a correct password, so it does not leak which emails exist.
        return error("account_suspended", 403)

    throttle.reset(ip, email)
    user = store.update("users", user["id"], {"last_login_at": now()})
    session.clear()
    session.permanent = True
    session["uid"] = user["id"]
    session["sv"] = user["session_version"]
    return jsonify({"user": public_user(user)})


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})


@bp.get("/me")
def me():
    return jsonify({"user": public_user(g.user) if g.get("user") else None})


@bp.post("/change-password")
@login_required
def change_password():
    body = request.get_json(silent=True) or {}
    if not verify_password(g.user["password_hash"], str(body.get("current", ""))):
        return error("invalid_credentials", 401)
    new = body.get("password")
    if problem := password_problem(new):
        return error(problem)
    user = current_app.store.update("users", g.user["id"], {
        "password_hash": hash_password(new),
        "session_version": secrets.token_hex(4),
    })
    session["sv"] = user["session_version"]  # keep this session, kill the others
    return jsonify({"ok": True})


def _valid_token(token: str):
    if not token or len(token) > 200:
        return None
    rec = current_app.store.find_one("reset_tokens", token_hash=hash_token(token))
    if not rec or rec.get("used") or rec.get("expires_at", 0) < now():
        return None
    return rec


@bp.get("/reset-password/check")
def check_reset_token():
    rec = _valid_token(request.args.get("token", ""))
    if not rec:
        return error("invalid_token", 400)
    user = current_app.store.get("users", rec["user_id"])
    return jsonify({"email": user["email"] if user else None})


@bp.post("/reset-password")
def reset_password():
    body = request.get_json(silent=True) or {}
    rec = _valid_token(str(body.get("token", "")))
    if not rec:
        return error("invalid_token", 400)
    new = body.get("password")
    if problem := password_problem(new):
        return error(problem)
    store = current_app.store
    store.update("reset_tokens", rec["id"], {"used": True})
    store.update("users", rec["user_id"], {
        "password_hash": hash_password(new),
        "session_version": secrets.token_hex(4),
    })
    return jsonify({"ok": True})
