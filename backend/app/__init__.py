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
    # Number of proxies in front of the app that append to X-Forwarded-For (Render: 1).
    hops = int(os.environ.get("PROXY_HOPS", "1"))
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=hops, x_proto=hops, x_host=hops)

    app.store = make_store(app.config)
    seed(app.store, app.config)

    from . import admins, auth, catalog, departments, media, taxonomy
    app.register_blueprint(auth.bp)
    app.register_blueprint(admins.bp)
    app.register_blueprint(catalog.bp)
    app.register_blueprint(media.bp)
    app.register_blueprint(taxonomy.bp)
    app.register_blueprint(departments.bp)

    logged_hops = []

    @app.before_request
    def _log_proxy_hops():
        # once per process: how many entries the proxies put in X-Forwarded-For (no addresses
        # logged). Lets us check PROXY_HOPS matches the hosting without exposing visitors.
        if not logged_hops:
            raw = request.environ.get("werkzeug.proxy_fix.orig", {}).get("HTTP_X_FORWARDED_FOR")
            logged_hops.append(1)
            app.logger.info("proxy check: X-Forwarded-For has %d entr(ies); PROXY_HOPS=%d",
                            len([x for x in (raw or "").split(",") if x.strip()]), hops)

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
