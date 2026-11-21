# Database schema

Production: PostgreSQL (Render). Local development: SQLite with WAL,
`PRAGMA foreign_keys=ON` and a 30s busy timeout. Alembic migrations:
`backend/alembic/versions/`.

## Tables

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `management_users` | management accounts | unique `username`; scrypt `password_hash`; `role` admin/manager; `is_active` |
| `management_sessions` | server-side sessions | unique `token_hash`; `expires_at`; `revoked_at` |
| `devotees` | central devotee record | indexed `mobile`, `full_name_mr`, `village`; `is_archived` |
| `events` | festivals, any year | `status` (draft/active/completed/cancelled), registration window, per-service toggles |
| `parayan_types` | parayan kinds per event | unique (`event_id`, `name_mr`) |
| `pahare_slots` | time slots per event date | unique (`event_id`, `slot_date`, `start_time`); `capacity` |
| `pahare_bookings` | pahare registrations | unique active (`slot_id`,`devotee_id`); `reference` unique |
| `parayan_registrations` | parayan registrations | unique active (`event_id`,`parayan_type_id`,`devotee_id`) |
| `aarti_times` | configurable aarti timings | unique (`event_id`, `aarti_time`) |
| `aarti_registrations` | honor family per aarti | unique active (`aarti_time_id`,`slot_date`) |
| `audit_logs` | management action history | actor, action, entity, details JSON, timestamp |
| `notifications` | in-app notifications | read flag, bilingual titles |
| `app_settings` | centre configuration | key/value |

All tables that management edits carry `created_at`, `updated_at`, and where
applicable `created_by`, `updated_by` / `attendance_marked_by`.

## Integrity rules

- Foreign keys use `RESTRICT` for devotee references (a devotee with
  registrations cannot be deleted) and `CASCADE` for event-owned configuration.
- Devotees are **archived**, never deleted from the UI.
- Active-only uniqueness uses partial unique indexes with
  `WHERE status = 'registered'`, supported by PostgreSQL and SQLite. A cancelled
  registration therefore frees the slot for a new one while history is kept.
- Capacity is validated in the transaction and re-checked by the unique index;
  concurrent duplicates raise `409`.
- Enums are stored as SQL enums on PostgreSQL and constrained strings on SQLite
  through SQLAlchemy's `Enum` type.

## Migration workflow

```bash
cd backend
# create a migration after changing models
.venv/Scripts/python -m alembic revision --autogenerate -m "describe change"
# apply
.venv/Scripts/python -m alembic upgrade head
```

Render runs the API through `backend/app/migrations.py`: every startup applies the
Alembic chain (`RUN_MIGRATIONS_ON_STARTUP=true`) before the first query. A database
that already has tables but no `alembic_version` (created before Alembic was used)
is adopted at the baseline revision and upgraded in place; revision
`e5a1c7b93f20` adds any column/table/index that is still missing. Nothing is
dropped or truncated, so existing accounts and registrations are preserved.
`AUTO_CREATE_TABLES` stays `false` in production so schema changes are explicit.

## Backups

Render PostgreSQL supports scheduled backups (choose a plan with retention) and
manual dumps:

```bash
pg_dump "$DATABASE_URL" --no-owner --format=custom > swami-seva-$(date +%F).dump
pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" swami-seva-YYYY-MM-DD.dump
```

Verify a restore into a staging database before relying on it.
