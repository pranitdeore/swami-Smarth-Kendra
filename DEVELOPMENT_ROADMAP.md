# Development Roadmap — Shri Swami Samartha Seva Kendra, Manmad

Status legend: **COMPLETE** · **IN PROGRESS** · **BLOCKED** · **NOT STARTED**

## Phase 1 — Foundation (COMPLETE)
- [x] FastAPI project, settings, database session, Alembic baseline
- [x] SQLAlchemy models for devotees, events, Pahare, Parayan, Aarti, management users, sessions, audit, settings
- [x] Pydantic schemas and shared service layer
- [x] Exception handling, request IDs, logging, rate limiting, CORS

## Phase 2 — Authentication & roles (COMPLETE)
- [x] scrypt password hashing and hashed session tokens
- [x] Single-use bootstrap accounts from environment variables
- [x] Forced first-login password change
- [x] Admin staff account management, password reset, activate/archive
- [x] Role checks on every restricted route
- [x] Audit logging

## Phase 3 — Public services (COMPLETE)
- [x] Pahare Seva with capacity, duplicates, cancellation and lookup
- [x] Parayan types and registrations
- [x] Aarti Honor calendar and day-wise booking
- [x] Events and yearly reuse
- [x] Devotee registration lookup
- [x] WhatsApp sharing of the public app link

## Phase 4 — Management panel (COMPLETE)
- [x] Dashboard from real data
- [x] Devotee CRUD, archive, dedupe, export
- [x] Pahare, Parayan and Aarti operation screens
- [x] Aarti calendar, manual add, edit, cancel, attendance, print, range filter
- [x] Admin capacity and closed-day configuration
- [x] Events administration
- [x] Reports and CSV export
- [x] Accounts, audit, settings
- [x] Responsive tables become cards on small screens
- [ ] Column sorting in management tables — NOT STARTED (lists use fixed server-side ordering)

## Phase 5 — Realtime & UX (COMPLETE)
- [x] Management WebSocket hub and public availability socket
- [x] Calendar availability refreshes on management changes and tab focus
- [x] Mobile-first design tokens, bottom navigation, off-canvas management drawer
- [x] Marathi-first labels with English toggle, large touch targets

## Phase 6 — Quality (COMPLETE for backend)
- [x] Backend test suite covering auth, roles, devotees, events, Pahare, Parayan, Aarti, reports/audit, health
- [x] Web production build (`tsc -b && vite build`)
- [x] Health endpoints `/health` and `/api/v1/health`
- [ ] Automated frontend E2E tests — NOT STARTED (manual browser checks only)

## Phase 7 — Deployment (BLOCKED)
- [x] `render.yaml` for the API service with migrations on start
- [x] `.gitignore` excludes `.env`, databases, WAL sidecars, builds, logs
- [ ] Push current work to GitHub — BLOCKED: GitHub account on this machine lacks access to the private repository
- [ ] Configure Render environment variables (SECRET_KEY, DATABASE_URL, bootstrap credentials) — BLOCKED: owner access needed
- [ ] Add the deployed web origin to `CORS_ORIGINS` and redeploy the newer API — BLOCKED: owner access needed (live API currently sends no CORS header and lacks the Aarti calendar route)
- [ ] Run PostgreSQL migrations on Render and verify the live health endpoint — BLOCKED: owner access needed
- [ ] Web frontend hosting decision — BLOCKED: owner choice

## Phase 8 — Mobile app (BLOCKED)
- [ ] APK/AAB build — BLOCKED: no Java/Android SDK or EAS credentials on this machine
- [x] Expo project and shared API client present

## Immediate next tasks
1. Owner signs in with the `Anujsw` GitHub account, then push the committed work.
2. Configure Render environment variables and deploy the migration `b7f3c2a91d04`.
3. Verify the deployed `/health` and one public booking flow on the live URL.
4. Add frontend smoke tests if requested.
