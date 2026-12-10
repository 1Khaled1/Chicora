import os
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class Config:
    # Render injects SECRET_KEY (generated in render.yaml). Locally we fall back to a
    # random key per process, which simply logs everyone out on restart.
    SECRET_KEY = os.environ.get("SECRET_KEY") or secrets.token_hex(32)

    # "json" until the OVH VPS + MariaDB exist; then "mariadb" (see storage/mariadb_store.py)
    STORAGE_BACKEND = os.environ.get("STORAGE_BACKEND", "json")
    DATA_DIR = Path(os.environ.get("DATA_DIR", ROOT / "backend" / "data"))
    DATABASE_URL = os.environ.get("DATABASE_URL", "")  # mysql+pymysql://user:pass@host/chicora

    # Header set by the edge proxy with the visitor's address (e.g. CF-Connecting-IP behind
    # Cloudflare). Only set it when every request is guaranteed to pass through that proxy.
    CLIENT_IP_HEADER = os.environ.get("CLIENT_IP_HEADER", "")

    FRONTEND_DIST = Path(os.environ.get("FRONTEND_DIST", ROOT / "frontend" / "dist"))

    # First super-admin, created on boot if no admin exists.
    BOOTSTRAP_ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@chicora.tn")
    BOOTSTRAP_ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")

    SESSION_COOKIE_NAME = "chicora_session"
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.environ.get("FLASK_ENV") != "development"
    PERMANENT_SESSION_LIFETIME = 60 * 60 * 8  # 8 hours

    RESET_TOKEN_TTL = 60 * 60  # 1 hour
    MAX_CONTENT_LENGTH = 6 * 1024 * 1024  # photo uploads (5 MB) + form overhead
