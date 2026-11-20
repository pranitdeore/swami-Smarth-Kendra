# API reference (v1)

Base URL: `http://127.0.0.1:8000` locally; `https://<service>.onrender.com` in
production. Interactive docs: `/api/docs`, schema: `/api/openapi.json`.

All errors are JSON: `{"detail": "<code>"}`. The front-end maps codes to Marathi
or English messages (`errors.<code>`).

## System

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | — | status, version, DB check |

## Public (no login)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/public/info` | centre details + active events + counts |
| GET | `/api/v1/public/events` | active/upcoming events |
| GET | `/api/v1/public/events/{id}` | event detail with services and dates |
| GET | `/api/v1/public/pahare/slots?event_id=&date=` | available slots (full slots omitted) |
| GET | `/api/v1/public/parayan/types?event_id=` | active parayan types |
| GET | `/api/v1/public/aarti/slots?event_id=&date=` | free aarti honors |
| POST | `/api/v1/public/pahare/bookings` | create pahare registration |
| POST | `/api/v1/public/parayan/registrations` | create parayan registration |
| POST | `/api/v1/public/aarti/registrations` | create aarti honor registration |
| GET | `/api/v1/public/lookup?reference=&mobile=` | a devotee's own registration |

Public booking body (pahare):

```json
{
  "event_id": 1,
  "slot_id": 42,
  "devotee": {
    "full_name_mr": "अनुज वाडनेरे",
    "full_name_en": "Anuj Wadnere",
    "mobile": "9822011101",
    "village": "मनमाड",
    "address": "मनमाड, जि. नाशिक"
  },
  "family_members": 2,
  "notes": null
}
```

Response: `reference` (`PSM-26-0001`), `status`, bilingual message, full booking.

Conflict codes: `slot_full`, `duplicate_booking`, `duplicate_registration`,
`event_not_active`, `registration_closed`, `registration_not_started`.

## Management authentication

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/v1/management/login` | username + password → token, user, expiry |
| POST | `/api/v1/management/logout` | revoke current session |
| GET | `/api/v1/management/me` | current user |
| POST | `/api/v1/management/change-password` | rotate own password (revokes sessions) |
| GET/POST | `/api/v1/management/users` | list/create management users (admin) |
| PATCH | `/api/v1/management/users/{id}` | role, name, active flag, password (admin) |

Send `Authorization: Bearer <token>`.

## Management data

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/management/dashboard` | counts, upcoming events, activity |
| GET | `/api/v1/management/audit` | audit log with filters |
| GET | `/api/v1/management/notifications` | in-app notifications |
| POST | `/api/v1/management/notifications/read` | mark all read |
| GET/PUT | `/api/v1/management/settings` | centre settings |

### Devotees

`GET/POST /api/v1/management/devotees`, `GET/PATCH /{id}`,
`GET /{id}/history`, `POST /{id}/archive`, `POST /{id}/restore`,
`GET /duplicates?mobile=&name=&exclude_id=`.

Search params: `q`, `village`, `include_archived`, `page`, `page_size`.

### Events

`GET/POST /api/v1/management/events`, `GET/PATCH/DELETE /{id}`,
`POST /{id}/pahare/slots`, `POST /{id}/parayan-types`,
`PATCH|DELETE /{id}/parayan-types/{type_id}`, `POST /{id}/aarti-times`,
`PATCH|DELETE /{id}/aarti-times/{aarti_id}`.

Slot generation body:

```json
{
  "start_date": "2026-11-30",
  "end_date": "2026-12-01",
  "slot_minutes": 60,
  "day_start": "00:00",
  "day_end": "24:00",
  "capacity": 2,
  "replace_existing": false
}
```

### Pahare

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/pahare/slots?event_id=&date=` | slots with capacity/availability |
| PATCH | `/pahare/slots/{id}` | capacity, active flag, note |
| GET | `/pahare/bookings` | filters: event, date, slot, status, attendance, q, page |
| POST | `/pahare/bookings` | management registration |
| PATCH | `/pahare/bookings/{id}` | move slot, family members, notes, attendance |
| POST | `/pahare/bookings/{id}/cancel` | cancel with reason |
| POST | `/pahare/bookings/{id}/attendance` | `{"attendance":"present"}` |

### Parayan

`GET/POST /pahare…` equivalent: `GET /parayan/registrations`, `POST`,
`PATCH /{id}`, `POST /{id}/cancel`, `POST /{id}/attendance`, `GET /parayan/types`.

### Aarti

`GET /aarti/slots?event_id=&date=`, `GET/POST /aarti/registrations`,
`PATCH /{id}`, `POST /{id}/cancel`, `POST /{id}/attendance`.

### Reports

`GET /api/v1/reports/{kind}?format=csv|xlsx|pdf[&event_id=]` where kind is one of
`pahare`, `parayan`, `aarti`, `devotees`, `attendance`, `slots`, `villages`,
`event-summary`, `activity`. Responses carry `Content-Disposition` filenames.

## WebSocket

`GET /api/v1/ws/management?token=<session token>` (or the `ssm_session` cookie).
Server frames: `{"type":"pahare.booking.created","payload":{…},"at":"…"}`.
Send `ping`, receive `{"type":"pong"}`. Unauthenticated sockets close with 4401.

## Rate limiting

120 requests/minute per IP+path; 10/minute for `/management/login`. Exceeding
returns `429` with `Retry-After`.
