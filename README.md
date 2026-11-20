# श्री स्वामी समर्थ सेवा केंद्र, मनमाड — SwamiSeva Digital

Digital seva management platform for **श्री स्वामी समर्थ सेवा केंद्र, मनमाड**:
public seva registration in Marathi/English, plus a protected management dashboard,
real PostgreSQL data, real-time updates and printable reports.

> ॥ श्री स्वामी समर्थ ॥

---

## What is included

| Layer | Technology | Location |
| --- | --- | --- |
| Backend API | Python 3.14, FastAPI, SQLAlchemy 2, Alembic | `backend/` |
| Database | PostgreSQL in production (SQLite for local dev) | migrations in `backend/alembic/` |
| Web app | React 19, TypeScript, Vite (public site + management dashboard) | `apps/web/` |
| Mobile app | React Native, Expo SDK 58, TypeScript (Android-first) | `apps/mobile/` |
| Shared | Marathi/English locale + API types + design tokens | `packages/shared/`, `packages/design-system/` |
| Docs | Architecture, API, DB, deployment, Android, Play Store, branding | `docs/` |

Public devotees **never log in**. Management access is a separate login with
server-side sessions, protected endpoints, rate limiting and an audit trail.

## Features

- **Home / Events** — active festivals, seva cards, language switch, no login.
- **Pahare seva** — configurable 24-hour slots, live availability, 5-step
  registration (person → date → time → review → confirmation), no overbooking,
  duplicate-prevention and transactional capacity checks.
- **Parayan** — configurable parayan types per event, search, edit, attendance.
- **Aarti honor** — configurable aarti times, one honor family per time slot.
- **Devotee database** — search by name/mobile/village, duplicate detection,
  reusable records, archive instead of delete, per-devotee seva history.
- **Management dashboard** — real counts, event summary, recent activity,
  quick actions, devotee/event/slot/registration management, attendance.
- **Reports** — CSV, Excel (XLSX) and PDF (embedded Devanagari font + official
  logo), plus browser print layout.
- **Real-time** — WebSocket broadcast to every open management screen with
  automatic reconnect; database remains the source of truth.
- **Audit trail** — every management action stored with actor, action, entity,
  timestamp and details.
- **Branding** — the official logo is used unmodified across web, mobile,
  splash, app icon, favicon, confirmations and PDF reports.

## Repository layout

```
backend/          FastAPI service, models, routers, tests, Alembic, report engine
apps/web/         React + Vite public site and management dashboard
apps/mobile/      Expo React Native app (public flows + management summary)
packages/shared/  Marathi/English dictionaries, API types, formatters
packages/design-system/  Colour/typography/spacing tokens + component styles
docs/             Architecture, API, database, deployment and Play Store guides
scripts/          Local development helpers
```

## Quick start (local development)

Requirements: Python 3.12+, Node.js 20+ (tested on Python 3.14 / Node 24).

```bash
# 1. Backend
cd backend
python -m venv .venv
# Windows: .venv/Scripts/python -m pip install -r requirements-dev.txt
# macOS/Linux: .venv/bin/python -m pip install -r requirements-dev.txt
.venv/Scripts/python -m alembic upgrade head

APP_ENV=development \
SEED_DEMO_DATA=true \
BOOTSTRAP_ADMIN_PASSWORD="Swami@2026" \
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000

# 2. Web app (second terminal, repository root)
npm install --workspace @swami/web --include-workspace-root
npm run dev --workspace @swami/web       # http://127.0.0.1:5173
```

The Vite dev server proxies `/api` (including WebSocket) to `http://127.0.0.1:8000`.

### Local management login

When `BOOTSTRAP_ADMIN_PASSWORD` is set and no management user exists, the
administrator is created once at startup:

- username: `admin` (or `BOOTSTRAP_ADMIN_USERNAME`)
- password: the value of `BOOTSTRAP_ADMIN_PASSWORD`

In development only, if no password is supplied, the documented development
password `swami@2026` is used and a warning is logged. **Production never
invents credentials**: without `BOOTSTRAP_ADMIN_PASSWORD` no admin is created.

Demo devotees/festival exist only when `SEED_DEMO_DATA=true`; they are clearly
marked as demo data in the event description and are never seeded in production.

## Tests

```bash
cd backend
.venv/Scripts/python -m pytest        # 33 tests
```

Covered: health, login/session/logout, protected routes, devotee CRUD +
duplicate detection, event validation, slot generation, booking, capacity,
duplicate booking, cancellation, concurrent overbooking prevention, parayan,
aarti, lookup privacy, CSV/XLSX/PDF exports, dashboard, audit, settings.

Frontend verification: production build (`npm run build --workspace @swami/web`),
manual Marathi/English typing checks (input visibility, 16px text, explicit
`color`/`-webkit-text-fill-color`) and an end-to-end public booking plus
management login and live dashboard refresh.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [Database schema](docs/DATABASE.md)
- [Design system & branding](docs/DESIGN-SYSTEM.md) · [Logo usage](docs/BRANDING.md)
- [Testing](docs/TESTING.md)
- [Render deployment](docs/DEPLOYMENT-RENDER.md)
- [Android / APK build](docs/ANDROID-BUILD.md)
- [Google Play checklist](docs/GOOGLE-PLAY-CHECKLIST.md)
- [Privacy policy](docs/PRIVACY-POLICY.md)

## Production architecture

```
Public web app (static)            Mobile app (APK / Play Store)
        |                                   |
        +--------- FastAPI on Render --------+
                          |
                  PostgreSQL on Render
```

Production API URL is supplied via `VITE_API_URL` (web) and
`EXPO_PUBLIC_API_URL` (mobile) — never hardcoded to localhost.
# Shri-Swami-Samartha-Seva-Kendra-Manmad
