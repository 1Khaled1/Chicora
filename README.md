<p align="center"><img src="docs/brand/logo.svg" alt="Chicora" width="380"></p>

# Chicora

E-commerce for new and second-hand clothes: a storefront and a backoffice, in French (default)
and Arabic (RTL), with a simple light design.

**Live:** https://chicora-a3ee.onrender.com

**Stack:** Vite · TypeScript · Flask · MariaDB (planned, Phase 2)

See **[VISION.md](VISION.md)** for the principles, architecture and roadmap. Update it with every change.

## Run locally

Two terminals:

```bash
cd backend && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
FLASK_ENV=development ADMIN_EMAIL=admin@chicora.tn ADMIN_PASSWORD='ChangeMe12345' python wsgi.py
```

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173 and sign in at `#/login` with the email and password above.

## Tests

Everything (backend unit tests, frontend type-check + build, browser regression test on a fresh server):

```bash
./scripts/test-all.sh
```

The browser test needs Playwright once: `cd tests/e2e && npm install && npx playwright install chromium`.
GitHub Actions runs the same script on every push (`.github/workflows/ci.yml`).

## Deploy (Render)

The service builds from the `Dockerfile` (frontend build, then Flask + gunicorn).
Environment variables:

| Name | Purpose |
|------|---------|
| `SECRET_KEY` | Signs the session cookie. Long and random. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First superadmin, created when no user exists. |
| `STORAGE_BACKEND` | `json` now; `mariadb` in Phase 2 (with `DATABASE_URL`). |

On the free plan, data resets whenever the service restarts (see VISION.md, *Known limits*).

## API overview

| Method | Path | Access |
|--------|------|--------|
| POST | `/api/auth/login`, `/api/auth/logout` | public |
| GET | `/api/auth/me` | public |
| POST | `/api/auth/change-password` | signed in |
| GET/POST | `/api/auth/reset-password[/check]` | token holder |
| GET/POST | `/api/admins` | superadmin |
| POST | `/api/admins/<id>/suspend` · `/activate` · `/reset-password` | superadmin |
| GET | `/api/products`, `/api/products/<id>` | public |
| POST | `/api/orders` | public |
| POST | `/api/orders/track` (number + phone) | public, rate-limited |
| GET | `/api/admin/orders?status=&q=` · `/api/admin/orders/<id>` | signed in |
| PATCH | `/api/admin/orders/<id>` (status, carrier, tracking_number, internal_note) | signed in |
| GET/POST/PUT/DELETE | `/api/admin/products[/<id>]` | signed in |
| POST | `/api/admin/uploads` (multipart `file`) → `{url}` | signed in |
| GET | `/uploads/<name>` | public |
| GET | `/api/departments` (active, with categories) | public |
| GET/POST | `/api/admin/departments` | signed in |
| PATCH/DELETE | `/api/admin/departments/<key>` (`move: -1/1`, `active`) | signed in |
| POST | `/api/admin/departments/<key>/categories` | signed in |
| PATCH/DELETE | `/api/admin/categories/<id>` | signed in |
| GET | `/api/types?department=` | public |
| POST/PATCH/DELETE | `/api/admin/types[/<key>]` | signed in |
| GET/POST/DELETE | `/api/admin/brands[/<id>]` | signed in |
| GET | `/api/admin/stats` | signed in |

Every `POST/PUT/PATCH/DELETE` must send the header `X-Chicora: 1` (CSRF guard).
