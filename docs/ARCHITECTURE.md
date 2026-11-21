# Architecture

## Goals

1. Public devotees can register for seva in under a minute, in Marathi, on a
   phone, without any account.
2. The kendra management can run registrations, attendance and reports from a
   laptop, with data that is protected and auditable.
3. Reusable every year: events, services, slots and timings are data, not code.

## Components

```
React web (public + management)  ─┐
Expo mobile (Android-first)      ─┼─ HTTPS/JSON ─→ FastAPI (Render) ─→ PostgreSQL (Render)
                                  └─ WebSocket (management only)
```

### Backend (`backend/`)

| Concern | Module |
| --- | --- |
| App wiring, CORS, rate limiting, health, WebSocket | `app/main.py` |
| Settings from environment (no secrets in code) | `app/config.py` |
| Engine/session, SQLite pragmas | `app/db.py` |
| ORM models + constraints | `app/models.py` |
| Request/response schemas | `app/schemas.py` |
| Authentication, roles, audit helper | `app/deps.py`, `app/security.py` |
| Domain rules (bookings, capacity, duplicates, dashboard) | `app/services.py` |
| Response decoration (availability) | `app/serializers.py` |
| Routers | `app/routers/*.py` |
| CSV/XLSX/PDF generation | `app/reports.py` |
| Real-time hub | `app/realtime.py` |
| Bootstrap admin + development demo data | `app/seed.py` |

Layering: routers validate/authorise and delegate to `services`; services own
transactions and business rules; serializers only shape output.

### Public vs management

- `/api/v1/public/*` requires no session and returns only public data
  (availability counts, event details, a devotee's own registration after the
  reference **and** registered mobile match).
- `/api/v1/management/*` and `/api/v1/reports/*` require a management session.
- Exactly three user types exist: `admin`, `management` (staff) and public
  devotees (no account). There is no super-admin, operator, auditor or viewer
  role; `require_admin` guards account, audit, settings-write and event-lifecycle
  endpoints, while management keeps the seva work.
- A newly created or reset account carries `must_change_password`; every
  management endpoint except `/me` and `/change-password` answers
  `403 password_change_required` until the temporary password is replaced.
- Management sessions are opaque random tokens; only a SHA-256 digest is stored.
  The web client keeps the token in `localStorage` and sends
  `Authorization: Bearer`; an HttpOnly cookie is also set for same-origin use.
  Mobile keeps the token in `expo-secure-store`.
- Passwords use `hashlib.scrypt` (stdlib, memory-hard) with a 16-byte salt.

### Booking integrity

`create_pahare_booking` runs in one transaction:

1. Validate event status, registration window and slot/event date.
2. Take a row lock (`SELECT … FOR UPDATE`) in PostgreSQL; on SQLite acquire the
   write lock with `BEGIN IMMEDIATE`.
3. Count active bookings for the slot and reject when capacity is reached.
4. Reject a duplicate active booking by the same devotee for the same slot.
5. Resolve or create the devotee record (mobile + exact name reuse).
6. Insert; a partial unique index (`status = 'registered'`) is the final guard.

The same pattern protects parayan (one type per devotee per event) and aarti
(one honor family per aarti time per date).

### Real-time

Management screens connect to `/api/v1/ws/management?token=…`. Mutations publish
events (`pahare.booking.created`, `devotee.updated`, …) from sync handlers via
`loop.call_soon_threadsafe`. Clients increment a revision counter and refetch;
WebSocket events never replace database validation. Reconnect uses exponential
backoff (1s → 15s) with a 25-second ping.

### Localisation

All static strings live in `packages/shared/src/i18n.ts` as a typed dictionary
with complete `mr` and `en` locales. Marathi is the default. User-entered text is
never translated. Dates/numbers are localized for display only.

### Front-end structure (`apps/web`)

- `src/api.ts` — typed fetch wrapper, token handling, report downloads.
- `src/i18n.tsx`, `src/auth.tsx`, `src/realtime.tsx` — providers.
- `src/components/ui.tsx` — design-system components (buttons, fields, modal,
  badges, stepper, pagination, loading/empty/error states).
- `src/pages/*` — public flows; `src/pages/management/*` — dashboard screens.

### Mobile structure (`apps/mobile`)

React Navigation native stack: Home, Pahare, Parayan, Aarti, Lookup, Management
login and Management summary. Same API, same dictionaries, same validation
rules. `EXPO_PUBLIC_API_URL` configures the API origin.

The management summary reuses a stored session (SecureStore on device), opens a
WebSocket to `/api/v1/ws/management` with automatic reconnect and debounced
refresh, and shows the live connection state — so counts update while the screen
is open, exactly like the web dashboard. The same app also builds for web
(`npm run web`), which is how it was verified without an emulator.
