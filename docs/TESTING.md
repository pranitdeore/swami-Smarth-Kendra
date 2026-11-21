# Testing & verification

## Automated backend tests

```bash
cd backend
.venv/Scripts/python -m pytest          # Windows
.venv/bin/python -m pytest              # macOS/Linux
```

45 tests, run against a throwaway SQLite database with the real FastAPI app and
lifespan (bootstrap admin + create_all). Files: `backend/tests/`.

| Area | Tests |
| --- | --- |
| System | health endpoint, public endpoints open, protected endpoints 401 |
| Auth | wrong password, login, `/me`, logout revocation, invalid token |
| Devotees | Marathi/English create, search by name/mobile/village, duplicate detection, edit, archive/restore, invalid mobile, history |
| Events | create with services, inverted dates rejected, 24-slot generation, idempotent re-generation, status/config updates, inactive event blocks public booking |
| Pahare | capacity decrement, duplicate booking rejected, full slot, cancel frees slot, rebook, invalid slot, devotee required, **6 concurrent bookings on capacity 1 → exactly one succeeds**, management booking + attendance |
| Parayan | create, duplicate rejected, list with filters, cancel, type/event mismatch |
| Aarti | free slots, registration, one honor per time/date, lookup, modification |
| Reports | auth required, CSV with Marathi content, XLSX (ZIP signature), PDF (`%PDF`), all report kinds, dashboard aggregates, audit entries, notifications, settings |
| Security | password hashing (scrypt), session revocation, private lookup requires reference + mobile |
| Roles | both initial accounts (`admin.sshree`, `staff.swami`) created once with forced first-login change, idempotent restart, no plaintext passwords; exactly `admin`/`management`; forced first-login password change; staff cannot reach accounts, audit, settings-write, event creation or admin reset; admin creates staff with a generated temporary password; reset revokes the old session; deactivate/archive blocks login; admin account is protected; public registration works with no token |

`test_pahare.py::test_concurrent_bookings_never_overbook` is the regression test
for overbooking under concurrency.

## Frontend checks

- `npm run build --workspace @swami/web` — TypeScript project build + Vite
  production bundle (must pass with zero errors).
- Manual browser verification performed in this build:
  - Home page renders in Marathi with the official logo (images loaded,
    aspect ratio 236:419 preserved).
  - Pahare flow: typed `अनुज वाडनेरे` and `Anuj Wadnere`; verified the input
    value, computed `color: rgb(44,33,24)`, `-webkit-text-fill-color` the same,
    16px font, opacity 1, visibility visible on a white background.
  - Completed a full public booking → confirmation `PSM-26-0001`, persisted in
    the database.
  - Management login (`admin`) → dashboard with live counts, WebSocket status
    "थेट जोडणी सक्रिय".
  - Created a booking via API while the dashboard was open; the dashboard counts
    updated automatically (`5 → 6` bookings, `11 → 12` devotees) without reload.

## Mobile checks

- `npx tsc --noEmit` in `apps/mobile` — passes.
- Android Hermes bundle: `npx expo export --platform android` — builds (852 modules).
- Expo web export served on `http://127.0.0.1:8082` and driven in a browser
  against the live API:
  - Home: official logo, Marathi copy, demo event with 48 slots.
  - Pahare flow: person → date → slot (Marathi digits, availability) → confirm
    → reference `PSM-26-0003`.
  - Management login (`admin`) → dashboard with real counts and the
    "थेट जोडणी सक्रिय" live badge.
  - A booking created through the API while the mobile dashboard was open moved
    the counts automatically (devotees 13 → 14, bookings 7 → 8) — the App-level
    WebSocket hook reconnected and refreshed without user action.
  - Session reuse: opening the management screen with a stored token skips the
    login form (web uses an in-memory token; native uses SecureStore).
- An APK was **not** built in this environment: no Java/Android SDK and no Expo
  account credentials are available. See [ANDROID-BUILD.md](ANDROID-BUILD.md)
  for the exact EAS steps and what still needs device testing.

## Continuous verification checklist

1. `pytest` green.
2. `npm run build --workspace @swami/web` green.
3. `tsc --noEmit` in `apps/mobile` green.
4. Health endpoint returns `{"status":"ok","database":"ok"}`.
5. Sign in, create one booking, cancel it, confirm report exports download.
