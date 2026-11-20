#!/usr/bin/env bash
# Start the backend and web app for local development (macOS/Linux).
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

if [ ! -d backend/.venv ]; then
  python3 -m venv backend/.venv
  backend/.venv/bin/python -m pip install -r backend/requirements-dev.txt
fi

(cd backend && .venv/bin/python -m alembic upgrade head)

if [ ! -d node_modules ]; then
  npm install --workspace @swami/web --include-workspace-root
fi

(cd backend && APP_ENV=development SEED_DEMO_DATA=true .venv/bin/python -m uvicorn app.main:app --reload --port 8000) &
api_pid=$!
trap 'kill $api_pid 2>/dev/null || true' EXIT

npm run dev --workspace @swami/web
