"""Product photo uploads.

Files are stored in DATA_DIR/uploads under a random name and served at /uploads/<name>.
Only JPEG, PNG and WebP are accepted, recognised by their first bytes (never by the file
name or the browser's Content-Type). SVG is refused on purpose: it can carry scripts.
The backoffice resizes photos in the browser before sending them (max 1600px), which also
drops EXIF data such as GPS position.

Phase 1 caveat: on the Render free plan the disk is wiped on restart, like the JSON data.
Phase 2: the same folder lives on the OVH VPS and nginx can serve it directly.
"""
from __future__ import annotations

import re
import secrets
from pathlib import Path

from flask import Blueprint, abort, current_app, jsonify, request, send_from_directory

from .security import error, login_required

bp = Blueprint("media", __name__)

MAX_IMAGE_BYTES = 5 * 1024 * 1024
LOCAL_URL_RE = re.compile(r"^/uploads/[a-f0-9]{24}\.(?:jpg|png|webp)$")
NAME_RE = re.compile(r"^[a-f0-9]{24}\.(?:jpg|png|webp)$")
MIMETYPES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}


def upload_dir() -> Path:
    d = Path(current_app.config["DATA_DIR"]) / "uploads"
    d.mkdir(parents=True, exist_ok=True)
    return d


def sniff(head: bytes) -> str | None:
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


def product_images(p: dict) -> list[str]:
    """All photos of a product, main photo first (older records only have image_url)."""
    imgs = p.get("images")
    if isinstance(imgs, list):
        return imgs
    return [p["image_url"]] if p.get("image_url") else []


def remove_if_orphan(*urls: str | None) -> None:
    """Delete uploaded files once no product points to them any more."""
    local = [u for u in urls if u and LOCAL_URL_RE.match(u)]
    if not local:
        return
    used = {u for p in current_app.store.all("products") for u in product_images(p)}
    for url in local:
        if url not in used:
            (upload_dir() / url.rsplit("/", 1)[1]).unlink(missing_ok=True)


@bp.post("/api/admin/uploads")
@login_required
def upload():
    f = request.files.get("file")
    if not f:
        return error("invalid_image")
    data = f.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        return error("image_too_large", 413)
    ext = sniff(data[:16])
    if not ext:
        return error("invalid_image")
    name = f"{secrets.token_hex(12)}.{ext}"
    (upload_dir() / name).write_bytes(data)
    return jsonify({"url": f"/uploads/{name}"}), 201


@bp.get("/uploads/<name>")
def serve(name: str):
    if not NAME_RE.match(name):
        abort(404)
    resp = send_from_directory(upload_dir(), name, mimetype=MIMETYPES[name.rsplit(".", 1)[1]])
    resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # names are never reused
    resp.headers["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
    return resp
