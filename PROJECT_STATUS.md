# Project Status — Shri Swami Samartha Seva Kendra, Manmad

_Last audited: 21 November 2026_

## Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2 |
| Database | SQLite for local development, PostgreSQL for production (`DATABASE_URL`) |
| Web | React 18 + TypeScript + Vite, React Router, shared workspace package |
| Mobile | Expo / React Native shell reusing the same API |
| Deployment | Render (FastAPI web service + PostgreSQL), web build served separately |

## Role model

Only three roles exist: `admin`, `management`, and the anonymous **devotee** (no account, no login).
Sessions are opaque bearer tokens stored hashed in the database with a 12-hour expiry; passwords use scrypt.
`admin` can manage staff accounts, reset passwords, close/open Aarti days and change Aarti capacity/capacity-driven settings.
`management` handles devotees, registrations, attendance and operational reports.

## Feature status

### Authentication & accounts — COMPLETE
- Single-use bootstrap credentials from environment variables (`BOOTSTRAP_ADMIN_USERNAME/PASSWORD`,
  `BOOTSTRAP_STAFF_USERNAME/PASSWORD`), seeded once behind an `initial_accounts_seeded` marker.
- Forced password change on first login; password reset revokes other sessions.
- Admin-only staff creation, activation/archival, password reset.
- Rate limiting on login and API, audit trail for management actions.
- Verified by `tests/test_auth.py`, `tests/test_initial_accounts.py`, `tests/test_roles.py`.

### Public devotee experience — COMPLETE
- Home, Events, Pahare, Parayan, Aarti, registration lookup, bottom navigation, Marathi-first copy with English toggle.
- Official logo used as supplied; no generated branding.
- WhatsApp share button with a Marathi message and the public app link (manual recipient choice only).

### Pahare Seva — COMPLETE
- Event-scoped dates, time slots, capacity, duplicate prevention, cancellation, management view, search/filter, export.
- **Gender-based schedule:** women 8:00 AM–8:00 PM, men 8:00 PM–8:00 AM across midnight. Filtering is applied by the
  public slots API (`gender` query) and re-validated when booking (`gender_window_mismatch`, `gender_required`).
- **12-hour clock everywhere in the app** (`formatTime`): `8:00 AM`, `12:00 PM`, `12:00 AM`.
- Verified by `tests/test_pahare.py` and `tests/test_pahare_gender.py`.

### Parayan — COMPLETE
- Configurable Parayan types per event, registration, management, status, search, export.
- Verified by `tests/test_parayan_aarti.py`.

### Aarti Honor (आरतीचे मानकरी) — COMPLETE
- Month calendar with Marathi/English labels, weekday names, Today shortcut, month navigation.
- Day-wise schedule with time, honor family, capacity, available/booked/full/cancelled states.
- Public 4-step booking flow (date → time → person → review) against real data.
- Management calendar, day list, manual add, edit date/time, attendance, cancel, date and range filters,
  search, pagination, printable daily schedule.
- Admin capacity editing per Aarti time and close/open-day overrides (`AartiDayConfig`).
- Booking rules enforced server-side: closed day, capacity, duplicate devotee per slot, event date range.
- Public WebSocket `/api/v1/ws/public` plus management hub broadcasts availability changes.
- Verified by `tests/test_aarti_calendar.py` and `tests/test_parayan_aarti.py`.

### Devotee database — COMPLETE
- Add/edit/archive, deduplication by mobile, search, filters, pagination, export, registration lookup.
- Verified by `tests/test_devotees.py`.

### Events — COMPLETE
- Create/edit/publish, dates, descriptions, Parayan types, Aarti times, yearly reuse by creating new event rows.
- Verified by `tests/test_events.py`.

### Reports, audit, settings — COMPLETE
- Operational reports and CSV exports, audit log (admin), settings view.
- Verified by `tests/test_reports_audit.py`.

### Live backend integration — CODE COMPLETE, LIVE CONFIG BLOCKED
- Web API base is centralized in `apps/web/src/api.ts`: `VITE_API_URL` when set, the Vite proxy in development
  (empty base → `localhost:8000`), and `https://swami-seva-backend.onrender.com` automatically in production builds.
- `render.yaml` sets `VITE_API_URL` for the static web service to the Render API origin.
- Requests have cold-start-aware timeouts (65 s reads, 45 s writes), one retry for network/timeout on reads,
  in-flight GET de-duplication, and friendly `errors.network` / `errors.timeout` messages.
- Verified: the production build targets the Render API (`GET /api/v1/public/info` issued to
  `swami-seva-backend.onrender.com`). The live API currently **rejects the browser request with a CORS error**
  and its deployment is older than this code (Aarti calendar returns 404, `/health` alias missing).

### Health & deployment — COMPLETE (configuration pending)
- `GET /health` and `GET /api/v1/health` report status, database reachability, version and environment without secrets.
- `render.yaml` defines the API service; PostgreSQL migration is documented but has not been run against a live Render database.

## Known limitations / blockers

1. **GitHub push blocked by authentication.** The local machine's `gh` CLI is signed in as `radhika-patekar`,
   which cannot see the private `Anujsw/Shri-Swami-Samartha-Seva-Kendra-Manmad` repository. The owner must sign in.
2. **Older Git history still contains SQLite WAL blobs.** They are untracked in the latest commit, but the previous
   commit `334ec17` retains them. Removing them from history requires a rewrite/force-push, which has not been done.
3. **APK/AAB not buildable locally** — no Java/Android SDK and no Expo credentials.
4. **PostgreSQL not installed locally**; all local tests use temporary SQLite databases.
5. **Live Render API needs two owner actions:** add the deployed frontend origin to `CORS_ORIGINS`
   (currently no `Access-Control-Allow-Origin` is returned) and redeploy the newer backend, which includes
   `/api/v1/public/aarti/calendar` and the `/health` alias. Until then the live site cannot load data cross-origin.
6. **Render environment variables and live deployment verification** require the owner's Render access.
6. **Management table column sorting is not implemented**; lists use fixed server-side ordering (newest or name order)
   with search, date filters, pagination and CSV reports.
