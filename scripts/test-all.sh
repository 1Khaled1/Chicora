#!/usr/bin/env bash
# Runs every test: backend unit tests, frontend type-check + build, then the browser
# regression test against a fresh server with throw-away data.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-5055}"
PY="${PYTHON:-python3}"

echo "== 1/3 Backend unit tests"
(cd "$ROOT/backend" && "$PY" -m pytest -q)

echo "== 2/3 Frontend type-check + build"
(cd "$ROOT/frontend" && npm run build --silent)

echo "== 3/3 Browser regression test"
DATA="$(mktemp -d)"
export ADMIN_EMAIL="e2e@chicora.tn" ADMIN_PASSWORD="E2e-$(date +%s)-pass9"
(cd "$ROOT/backend" && PROXY_HOPS=0 FLASK_ENV=development DATA_DIR="$DATA" FRONTEND_DIST="$ROOT/frontend/dist" \
  "$PY" -m gunicorn wsgi:app --bind "127.0.0.1:$PORT" --workers 1 --threads 4 --log-level warning) &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; rm -rf "$DATA"' EXIT
for _ in $(seq 1 50); do curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null && break; sleep 0.2; done
BASE_URL="http://127.0.0.1:$PORT/" node "$ROOT/tests/e2e/regression.cjs"
echo "== All tests passed"
