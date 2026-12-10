from __future__ import annotations

import logging
import os

from flask import Flask, jsonify, request, send_from_directory
from werkzeug.middleware.proxy_fix import ProxyFix

from .config import Config
from .seed import seed
from .security import csrf_guard, load_current_user, security_headers
from .storage import make_store


def create_app(overrides: dict | None = None) -> Flask:
    logging.basicConfig(level=logging.INFO)
    app = Flask(__name__, static_folder=None)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    app.store = make_store(app.config)
    seed(app.store, app.config)

    from . import admins, auth, catalog, departments, media, taxonomy
    app.register_blueprint(auth.bp)
    app.register_blueprint(admins.bp)
    app.register_blueprint(catalog.bp)
    app.register_blueprint(media.bp)
    app.register_blueprint(taxonomy.bp)
    app.register_blueprint(departments.bp)

    app.before_request(csrf_guard)
    app.before_request(load_current_user)
    app.after_request(security_headers)

    @app.get("/api/health")
    def health():
        # short commit id (Render sets RENDER_GIT_COMMIT): lets CI wait for the deploy it tests
        version = os.environ.get("RENDER_GIT_COMMIT", "dev")[:7]
        return jsonify({"status": "ok", "storage": app.config["STORAGE_BACKEND"], "version": version})

    @app.errorhandler(404)
    def not_found(_e):
        if request.path.startswith(("/api/", "/uploads/")):
            return jsonify({"error": "not_found"}), 404
        return spa("")

    @app.errorhandler(405)
    def not_allowed(_e):
        return jsonify({"error": "method_not_allowed"}), 405

    @app.errorhandler(413)
    def too_large(_e):
        return jsonify({"error": "payload_too_large"}), 413

    dist = app.config["FRONTEND_DIST"]

    @app.get("/")
    @app.get("/<path:path>")
    def spa(path: str = ""):
        if path.startswith("api/"):
            return jsonify({"error": "not_found"}), 404
        target = dist / path
        if path and target.is_file():
            resp = send_from_directory(dist, path)
            if path.startswith("assets/"):
                resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return resp
        if (dist / "index.html").is_file():
            resp = send_from_directory(dist, "index.html")
            resp.headers["Cache-Control"] = "no-cache"
            return resp
        return "Frontend not built. Run: cd frontend && npm run build", 503

    return app
