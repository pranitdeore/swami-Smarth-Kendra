# Development Log

## 2026-11-21 — Fix: Render deploy crashed on `management_users.is_archived`

### Root cause
- The production API started without applying the Alembic revisions: with `APP_ENV=production`
  `Base.metadata.create_all` is skipped, and the dashboard start command was not the Blueprint's
  `alembic upgrade head && ...`. The first ORM query (`ensure_initial_accounts`) selects
  `management_users.is_archived`, so startup crashed because the production database did not have it.
- `alembic upgrade head` could not repair it either: a database created before Alembic has all tables
  but no `alembic_version`, so the baseline revision fails on the existing tables.

### Fix
- `backend/app/migrations.py`: schema gate in the FastAPI lifespan applies `alembic upgrade head`
  before any ORM query, adopts a pre-Alembic database at baseline `5431e0122515`, then repairs additively.
- `backend/app/schema_repair.py` + revision `e5a1c7b93f20`: add only the missing columns
  (`management_users.is_archived`, `must_change_password`, `aarti_times.capacity`), the
  `aarti_day_configs` table and the Aarti indexes. No drops, no truncation, no account changes.
- Revisions `9d2b7c4f1a60` and `b7f3c2a91d04` are guarded, so adopting a database that already has the
  newer columns/tables cannot fail with duplicate column/index errors.
- `render.yaml`: plain `uvicorn` start command (migrations run in-app) plus `RUN_MIGRATIONS_ON_STARTUP`.
- CORS: the deployed web origins are default-allowed and `CORS_ORIGINS` now extends that list instead of
  replacing it. Web/mobile production API URL (`https://swami-seva-backend.onrender.com`) is unchanged
  and matches `render.yaml`.

### Verified
- Legacy DB (tables, no `alembic_version`): adopted, migrated to `e5a1c7b93f20`, existing account row kept.
- Stamped-at-head DB with `is_archived` dropped: startup repair restored the column and kept the rows.
- Local DB upgraded `b7f3c2a91d04 -> e5a1c7b93f20`: both accounts and the single devotee unchanged.
- `alembic check` on a fresh database: no new upgrade operations.
- `APP_ENV=production` startup: `/health` ok; CORS allows the Render web origin, rejects an unknown origin.
- Backend tests: 56 passed (54 existing + 2 schema-repair regression tests).
- Not run: deploy against the real Render PostgreSQL (no credentials/dashboard access here).

## 2026-11-21 — Session: data cleanup, account audit and login verification (local DB)

### Data cleanup (SQLite `backend/swami_seva.db`)
- Backup first: `backups/swami_seva-local-20261121-150208.db` (plus `.db.copy`), removed rows exported to `backups/cleanup-20261121-150427.json`.
- Removed: 1 demo event (explicitly marked demo), 216 demo Pahare slots, 5 Pahare bookings, 3 Parayan types,
  4 Parayan registrations, 3 Aarti times, 3 Aarti registrations, 11 seeded/test devotees, 2 test notifications,
  18 stale sessions and the test account `seva.001`.
- Preserved: both documented accounts, centre settings/marker, audit history (actor link nulled), migration state,
  and the legitimate public devotee record for Anuj Sanjay Wadnere.
- Result: 0 orphans, 0 foreign-key violations, `PRAGMA integrity_check` ok, Alembic at head `b7f3c2a91d04`.

### Accounts and authentication
- `admin.sshree` — ADMIN, active, password authenticates, full admin endpoints reachable.
- `staff.swami` — MANAGEMENT, active, documented password no longer matched -> reset to a generated single-use
  password with `must_change_password = true` (credentials file under ignored `backups/`).
- Verified over real HTTP: admin/management login and roles, wrong password/unknown user rejected, pending staff
  blocked from operations, admin-only endpoints, public access without auth, logout and post-logout 401 — 18/18 checks.
- Seed script tested three times on a fresh database: exactly two accounts, no duplicates.

### Login UI
- Added show/hide password control to the web and mobile management login, with Marathi/English labels.
- Web: wrong credentials show the Marathi error, admin login redirects to `/management`, logout returns to login.
- Fixed `scripts/create_admin.py` role values (`management`, not `manager`).

### Testing
- Backend: 54 passed. Web build passed. Mobile `tsc --noEmit` passed.
- Not tested: production Render database (no access), physical Android device, staff password-change screen after the reset.

## 2026-11-21 — Session: mobile app connected to the live backend

### Implemented
- `apps/mobile/src/api.ts` is now the centralized API configuration: production default
  `https://swami-seva-backend.onrender.com`, development fallback `http://10.0.2.2:8000`, and
  `EXPO_PUBLIC_API_URL` as an override.
- 75 s timeout (Render cold starts), one retry for idempotent reads, and HTTP 502/503/504 mapped to
  the Marathi "server is starting" message.
- Mobile Pahare screen gained the gender step (women 8:00 AM–8:00 PM, men 8:00 PM–8:00 AM), sends
  `gender` when booking, filters/sorts slots client-side as well, and shows slot loading/error states.
- `eas.json` pins the production URL in the `preview` and `production` profiles; the `development`
  profile keeps the emulator URL. Removed the invalid placeholder EAS project id.
- App version 1.0.1 / versionCode 2. Backend default CORS origins now include the local web and
  Expo web ports (5174, 8081).

### Verified
- Live endpoints: `/api/v1/public/info`, `pahare/slots`, `aarti/slots`, `parayan/types`,
  `lookup`, `management/login` (401 on bad credentials) all reachable over HTTPS.
- Android production export bundles the Render URL; only Expo's own dev-server constant
  `localhost:8081` remains, no API localhost.
- `tsc --noEmit` and `expo config` pass; backend suite 54 passed.
- Not verified: an installable APK/AAB (needs the owner's Expo/EAS account and project id), and a
  deployed Render backend carrying the latest gender validation/CORS changes.

## 2026-11-21 — Session: gender-based Pahare slots + 12-hour clock

### Implemented
- `formatTime` now renders 12-hour AM/PM times app-wide (`8:00 AM`, `12:00 PM`, `12:00 AM`), so Pahare slots and
  management tables no longer show 24-hour values.
- Pahare booking time step now starts with a gender choice (महिला 8:00 AM–8:00 PM, पुरुष 8:00 PM–8:00 AM). Slots are
  filtered to that window, evening-first across midnight for men, with a selected-slot reset when gender changes.
- Backend rules in `services.py`: `normalize_gender`, `slot_matches_gender`, `pahare_gender_sort_key`.
  `GET /public/pahare/slots` accepts `gender` and returns only matching slots (invalid values → `invalid_gender`).
  `POST /public/pahare/bookings` accepts `gender`, requires it for anonymous bookings (`gender_required`) and rejects
  cross-window attempts (`gender_window_mismatch`); management bookings with no gender stay allowed.
- Gender is saved to a devotee record when it is missing.

### Verified
- `pytest`: 54 passed (new `test_pahare_gender.py` covers female window, male overnight window, midnight crossing,
  invalid gender, gender mismatch and missing gender).
- Web production build passes.
- Browser at 390 px: female list = 12 hourly slots 8:00 AM–8:00 PM; male list starts 8:00 PM, includes
  `11:00 PM – 12:00 AM` and ends `7:00 AM – 8:00 AM`; switching gender clears the selected slot and disables Next;
  no horizontal overflow; Marathi page and management Pahare table show 12-hour times.
- Not repeated: a full UI booking submission for this screen (backend tests cover submission, duplicate, capacity).

## 2026-11-21 — Session: live Render backend integration + full responsive audit

### Implemented
- `apps/web/src/api.ts`: production builds now default to `https://swami-seva-backend.onrender.com` while development
  keeps the empty base and Vite proxy. `VITE_API_URL` still overrides.
- Cold-start handling: 65 s read / 45 s write timeouts, single retry for read network/timeout failures, in-flight GET
  de-duplication, and `errors.timeout` copy (Marathi + English).
- `render.yaml`: static web service now carries `VITE_API_URL=https://swami-seva-backend.onrender.com`.
- **Fixed event cards showing `undefined`**: `GET /api/v1/management/events` now returns full `EventDetailOut` objects
  (parayan/aarti counts, Pahare slot count), matching the UI.

### UI audit performed (browser, real data)
- 360 px: Home, Events, Pahare, Parayan, Aarti, Lookup, Dashboard, Devotees, Events admin, Reports, Aarti admin,
  Accounts. Checked `scrollWidth === clientWidth` on each visited page; no horizontal overflow.
- 768 px: Accounts page — no overflow, single-column management shell.
- 1440 px: Aarti admin — two-column calendar/schedule, no overflow.
- Fixed on the spot: Aarti admin calendar/schedule now stack below 1100 px; event cards show real counts.

### Verified
- Backend pytest: 50 passed.
- Web production build passes and points at the Render API (confirmed request URL in the browser network log).
- Live API: `/api/v1/public/info` and `/api/v1/public/pahare/slots` return 200; `/api/v1/public/aarti/calendar` returns 404
  (deployed build is older); browser request is blocked by CORS because the live API returns no
  `Access-Control-Allow-Origin`.

## 2026-11-21 — Session: Aarti calendar completion, sharing, health, docs

### Inspected
- Repository root, Git status/branch/remote/history, `.gitignore`.
- Backend application, routers, services, models, migrations, tests, Render configuration.
- Web app routes, pages, shared types/i18n, design tokens and management layout.

### Implemented
- **Aarti management fix:** the events list endpoint intentionally omits nested Aarti times, which crashed the
  management page. The page now loads `GET /api/v1/management/events/{id}` into `eventDetail` for the capacity
  configuration and edit-time dropdown, and refreshes it after a capacity change.
- **Aarti admin layout:** the calendar and day schedule now stack below 1100px instead of squeezing side by side on
  phones, and the calendar opens on the event's first month so it always matches the selected date.
- **WhatsApp sharing:** `apps/web/src/lib/share.ts` builds a Marathi message with the public app link and opens
  `wa.me`; the home hero has a share button. No automated messaging, no stored tokens.
- **Health alias:** added `GET /health` (in addition to `/api/v1/health`) for Render health checks.
- **Tests:** isolated the unauthenticated-access test by clearing the shared TestClient cookie before asserting 401,
  since earlier tests sign in on the same session-scoped client.
- **Documentation:** `PROJECT_STATUS.md`, `DEVELOPMENT_ROADMAP.md`, `DEVELOPMENT_LOG.md`.

### Verified
- `npm run build --workspace @swami/web` passes (TypeScript + Vite).
- Backend pytest suite run after the changes (see latest run in the session report).
- Public Aarti booking was exercised in a browser earlier: real booking `ART-26-0001`, day then reported full (3/3).
- Management Aarti page re-checked at 390px: renders, December 2026 calendar, 3/3 booked day, capacity controls visible,
  no horizontal overflow (`scrollWidth === clientWidth`).
- Home page at 390px shows the WhatsApp share button.
- Public WebSocket `/api/v1/ws/public` accepted a connection and delivered its `connected` frame.

### Errors / limitations
- GitHub push blocked: `gh` is authenticated as `radhika-patekar`, which cannot access the private `Anujsw` repository.
  `git push` returns `remote: Repository not found`. Local commit exists; no force-push attempted.
- Git history `334ec17` still contains previously tracked SQLite WAL files.
- Render/PostgreSQL deployment not verified; no owner credentials available here.

### Git
- Branch `main`, remote `origin` set to `https://github.com/Anujsw/Shri-Swami-Samartha-Seva-Kendra-Manmad.git`.
- Commit `b2f7ccf` (role accounts + Aarti calendar + UI refinement) created in the previous session.
- This session's changes are committed together (see final report for the hash).

### Next
1. Owner authenticates as `Anujsw`, then push `main`.
2. Configure Render environment variables and verify `/health` and a live booking.
