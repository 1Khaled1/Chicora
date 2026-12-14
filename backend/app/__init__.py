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

    from . import admins, auth, catalog, departments, media, orders, taxonomy
    app.register_blueprint(auth.bp)
    app.register_blueprint(admins.bp)
    app.register_blueprint(catalog.bp)
    app.register_blueprint(media.bp)
    app.register_blueprint(taxonomy.bp)
    app.register_blueprint(departments.bp)
    app.register_blueprint(orders.bp)

    logged_hops = []

    @app.before_request
    def _log_proxy_shape():
        # Once per process, for the first request that came through the public proxies:
        # describe the client-IP headers WITHOUT logging any address, so PROXY_HOPS /
        # CLIENT_IP_HEADER can be set from evidence. Values compared, never printed.
        env = request.environ
        xff = env.get("HTTP_X_FORWARDED_FOR")
        if logged_hops or not xff:
            return
        logged_hops.append(1)
        parts = [x.strip() for x in xff.split(",") if x.strip()]
        cf = env.get("HTTP_CF_CONNECTING_IP")
        tci = env.get("HTTP_TRUE_CLIENT_IP")
        real = env.get("HTTP_X_REAL_IP")
        app.logger.info(
            "proxy check: xff_entries=%d cf_connecting_ip=%s true_client_ip=%s x_real_ip=%s "
            "cf_equals_xff_first=%s cf_equals_xff_last=%s PROXY_HOPS=%d CLIENT_IP_HEADER=%s",
            len(parts), bool(cf), bool(tci), bool(real),
            bool(cf and parts and cf == parts[0]), bool(cf and parts and cf == parts[-1]),
            hops, app.config.get("CLIENT_IP_HEADER") or "-")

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
