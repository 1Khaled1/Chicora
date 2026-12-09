from __future__ import annotations

import secrets

from flask import Blueprint, current_app, g, jsonify, request

from .security import (
    EMAIL_RE, ROLES, error, hash_password, hash_token, new_id, now,
    password_problem, public_user, superadmin_required,
)

bp = Blueprint("admins", __name__, url_prefix="/api/admins")


@bp.get("")
@superadmin_required
def list_admins():
    users = sorted(current_app.store.all("users"), key=lambda u: u.get("created_at", 0))
    return jsonify({"admins": [public_user(u) for u in users]})


@bp.post("")
@superadmin_required
def create_admin():
    body = request.get_json(silent=True) or {}
    email = str(body.get("email", "")).strip().lower()
    name = str(body.get("name", "")).strip()[:80]
    role = body.get("role", "admin")
    password = body.get("password")
    if not EMAIL_RE.match(email):
        return error("invalid_email")
    if not name:
        return error("missing_fields")
    if role not in ROLES:
        return error("invalid_role")
    if problem := password_problem(password):
        return error(problem)
    store = current_app.store
    if store.find_one("users", email=email):
        return error("email_taken", 409)
    user = store.insert("users", {
        "id": new_id(), "email": email, "name": name, "role": role, "status": "active",
        "password_hash": hash_password(password), "session_version": secrets.token_hex(4),
        "created_at": now(), "created_by": g.user["id"], "last_login_at": None,
    })
    return jsonify({"admin": public_user(user)}), 201


def _target(admin_id: str):
    user = current_app.store.get("users", admin_id)
    if not user:
        return None, error("not_found", 404)
    if user["id"] == g.user["id"]:
        return None, error("cannot_target_self", 400)
    return user, None


def _active_superadmins() -> int:
    return sum(1 for u in current_app.store.all("users")
               if u["role"] == "superadmin" and u["status"] == "active")


@bp.post("/<admin_id>/suspend")
@superadmin_required
def suspend(admin_id):
    user, err = _target(admin_id)
    if err:
        return err
    if user["role"] == "superadmin" and _active_superadmins() <= 1:
        return error("last_superadmin", 400)
    user = current_app.store.update("users", user["id"], {
        "status": "suspended", "session_version": secrets.token_hex(4),
    })
    return jsonify({"admin": public_user(user)})


@bp.post("/<admin_id>/activate")
@superadmin_required
def activate(admin_id):
    user, err = _target(admin_id)
    if err:
        return err
    user = current_app.store.update("users", user["id"], {"status": "active"})
    return jsonify({"admin": public_user(user)})


@bp.patch("/<admin_id>")
@superadmin_required
def update_admin(admin_id):
    user, err = _target(admin_id)
    if err:
        return err
    body = request.get_json(silent=True) or {}
    changes = {}
    if "name" in body:
        changes["name"] = str(body["name"]).strip()[:80] or user["name"]
    if "role" in body:
        if body["role"] not in ROLES:
            return error("invalid_role")
        if user["role"] == "superadmin" and body["role"] != "superadmin" and _active_superadmins() <= 1:
            return error("last_superadmin", 400)
        changes["role"] = body["role"]
    user = current_app.store.update("users", user["id"], changes)
    return jsonify({"admin": public_user(user)})


@bp.post("/<admin_id>/reset-password")
@superadmin_required
def issue_reset(admin_id):
    """Creates a one-time reset link. No email service yet (Phase 3), so the
    super-admin hands the link to the person directly."""
    user = current_app.store.get("users", admin_id)
    if not user:
        return error("not_found", 404)
    token = secrets.token_urlsafe(32)
    expires = now() + current_app.config["RESET_TOKEN_TTL"]
    current_app.store.insert("reset_tokens", {
        "id": new_id(), "user_id": user["id"], "token_hash": hash_token(token),
        "expires_at": expires, "used": False, "created_by": g.user["id"], "created_at": now(),
    })
    return jsonify({"reset_path": f"/#/reset-password?token={token}", "expires_at": expires})
