# Deployment on Render

Architecture: **static web app + FastAPI web service + PostgreSQL**, all on
Render. Mobile builds talk to the same API.

`render.yaml` at the repository root is a Blueprint that creates everything.

## 1. Prerequisites

- GitHub repository containing this project.
- Render account.
- A strong management password (12+ characters) for the bootstrap admin.

## 2. Create the Blueprint

1. Render Dashboard → **New → Blueprint**.
2. Select the repository, branch `main`.
3. Render reads `render.yaml` and proposes:
   - `swami-seva-db` (PostgreSQL, free plan)
   - `swami-seva-api` (Python web service, root directory `backend`)
   - `swami-seva-web` (static site)
4. Fill the `sync: false` values when prompted:
   - `BOOTSTRAP_ADMIN_PASSWORD` — defaults to the documented initial password
     `shree.swami` for login `admin.sshree`; set your own before the first
     deploy. Either way the account must change it at first sign-in.
   - `BOOTSTRAP_STAFF_PASSWORD` — initial password for the `staff.swami`
     management account (same default and first-login rule).
   - `CORS_ORIGINS` — the static site origin, e.g.
     `https://swami-seva-web.onrender.com`. Add the custom domain later too.
     Separate multiple origins with commas, no trailing slash.
   - `VITE_API_URL` — the API origin, e.g.
     `https://swami-seva-api.onrender.com` (no trailing slash).
5. Apply. The API applies the Alembic migrations itself during startup (before the
   first database query), so it also works when the service's start command in the
   Render dashboard is a plain `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

## 3. Verify

```bash
curl https://swami-seva-api.onrender.com/api/v1/health
# {"status":"ok","detail":"ok","database":"ok", ...}
```

- Open `https://swami-seva-web.onrender.com` → Marathi home page with the logo.
- Open `/management` → sign in with `admin` + the password you set.
- Create an event, generate slots, register a devotee, export a PDF report.

If the dashboard stays on the login screen, check `CORS_ORIGINS` and
`VITE_API_URL` (both must be exact origins, and the web app must be rebuilt
after changing `VITE_API_URL` — Render does this automatically on deploy).

## 4. Environment variables (API)

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | supplied by the Render database |
| `APP_ENV` | yes | `production` |
| `CORS_ORIGINS` | yes | comma-separated allowed browser origins |
| `BOOTSTRAP_ADMIN_PASSWORD` | first deploy | creates the first admin only when no user exists |
| `BOOTSTRAP_ADMIN_USERNAME` | no | default `admin.sshree` |
| `BOOTSTRAP_STAFF_USERNAME` | no | default `staff.swami` |
| `BOOTSTRAP_STAFF_PASSWORD` | no | initial staff password, default `shree.swami`; used only while the account does not exist |
| `SESSION_TTL_HOURS` | no | default 12 |
| `SEED_DEMO_DATA` | no | must be `false` in production |
| `AUTO_CREATE_TABLES` | no | `false`; migrations manage the schema |
| `RUN_MIGRATIONS_ON_STARTUP` | no | `true`; applies the Alembic chain and adopts pre-Alembic databases |
| `RATE_LIMIT_PER_MINUTE` | no | default 120 |
| `LOGIN_RATE_LIMIT_PER_MINUTE` | no | default 10 |

After the first successful deploy and the forced password change, remove
`BOOTSTRAP_ADMIN_PASSWORD` from the environment — changing it later does not
change the existing admin password. Staff accounts are then created by the admin
under Management accounts (temporary password shown once). Use Settings → Change password, or:

```bash
cd backend
DATABASE_URL="postgresql://…" python scripts/create_admin.py \
  --username seva --name "सेवा व्यवस्थापक" --password "…" --role manager
```

## 5. Custom domain

1. Render → static site → Settings → Custom Domains → add `sevasamarthmanmad.org`
   (and `www`).
2. Add the DNS records Render shows at the domain registrar.
3. Add the final origin(s) to `CORS_ORIGINS` and redeploy the API.
4. Rebuild the web app (automatic on deploy) so `VITE_API_URL` stays correct.
5. For mobile, point `EXPO_PUBLIC_API_URL` at the API domain before building the
   APK/AAB.

## 6. Backups and monitoring

- Enable a database plan with backups; take a manual dump before major changes:
  `pg_dump "$DATABASE_URL" --no-owner --format=custom > backup.dump`.
- Health check path is `/api/v1/health` (Render restarts unhealthy instances).
- API logs include a request id; errors never include stack traces to clients.
- Rate limiting is per instance and in-memory; if you scale to multiple API
  instances, move limits to a shared store.

## 7. Mobile release pointing

`apps/mobile/.env` (or EAS environment variables):

```
EXPO_PUBLIC_API_URL=https://swami-seva-api.onrender.com
```

Rebuild the APK/AAB after changing it. See [ANDROID-BUILD.md](ANDROID-BUILD.md).

## 8. What was and was not deployed here

This repository is production-ready and Render-configured, but it has **not**
been deployed by the build agent: no Render account or credentials were
provided, and the Sites host cannot run Python/PostgreSQL. Follow the steps
above to publish.
