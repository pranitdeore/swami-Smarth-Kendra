# Roles and access control

The application has **exactly three user types**. No super-admin, operator,
coordinator, auditor or viewer role exists anywhere in the database, API, UI or
seed data.

| | ADMIN | MANAGEMENT (staff) | DEVOTEE (public) |
| --- | --- | --- | --- |
| Login required | yes (`admin.sshree` initially) | yes (created by admin) | **no** |
| Home page & seva registration | yes | yes | yes |
| Management dashboard | full | operational | — |
| Devotees: view / add / edit / archive / delete | yes | yes | — |
| Pahare / Parayan / Aarti registrations & attendance | yes | yes | own registration via reference + mobile |
| Events: create, edit, publish, cancel | yes | — (schedules only) | — |
| Reports & exports | all | permitted reports | — |
| Audit history | yes | — | — |
| Centre settings | yes | read-only | — |
| **Management accounts** (create, reset, activate/deactivate, archive) | yes | — | — |
| Own password change | yes | yes | — |

## Initial accounts

| Role | Login ID | Bootstrap password (may have been changed) |
| --- | --- | --- |
| `ADMIN` | `admin.sshree` | `shree.swami` |
| `MANAGEMENT` | `staff.swami` | `shree.swami` |

Both are created **once** during initial setup, stored only as scrypt hashes
(`management_users.password_hash`), never returned by any API or written to logs.
`must_change_password` forces a new password before any other management
endpoint is reachable. The passwords above are bootstrap defaults only; an
installed deployment may already have replaced them. Administrators should use
**Management accounts → reset password** rather than assuming a bootstrap
password still works. A marker in `app_settings` (`initial_accounts_seeded`)
stops restarts from recreating or resetting them; if an account already exists,
its password, active state and archived state are left untouched. Overrides:
`BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD`,
`BOOTSTRAP_STAFF_USERNAME`, `BOOTSTRAP_STAFF_PASSWORD` (only used when the
account does not exist).

## Staff account lifecycle (admin only)

1. Admin → **Management accounts** → New staff account (name, optional login ID).
2. Backend generates a unique login ID (`seva.001`, `seva.002`, …) and a secure
   temporary password (`Seva-` + 10 random characters). The password is returned
   **once**, shown in a copyable panel, and only its hash is stored.
3. Staff signs in with the temporary password and is forced to set their own.
4. Admin can reset the password (new temporary password, all sessions revoked),
   deactivate/reactivate, edit name/login ID, or archive the account. Archived
   accounts cannot sign in but remain in the audit history.
5. The admin account itself cannot be deactivated, archived or reset by anyone;
   its password is changed through Change password.

## Enforcement

- `require_admin` dependency guards `/management/users*`, `/management/audit`,
  `PUT /management/settings` and event create/update/cancel.
- `current_user` blocks every management endpoint with
  `403 password_change_required` until a pending password change is completed;
  only `/me` and `/change-password` accept the pending state.
- Management login and the admin login share one interface; the role in the
  response decides the navigation (admin-only links are hidden and the API
  rejects them regardless).
- The public API (`/api/v1/public/*`) never requires a session.

## Verification performed (this build)

| Check | Result |
| --- | --- |
| Only `admin` and `management` roles in the users table / API | ✅ automated test |
| Admin `admin.sshree` logs in with the initial password | ✅ browser + API |
| Management `staff.swami` logs in with the initial password and is forced to change it | ✅ browser + automated test |
| Both accounts created once; a second start neither resets nor duplicates them | ✅ automated test (marker + restart) |
| Forced password change on first login | ✅ browser + automated test |
| Admin creates staff with generated login + temporary password | ✅ browser (`seva.001`) + automated test |
| Staff first login forces a new password | ✅ browser + automated test |
| Staff dashboard without admin sections | ✅ browser (no Accounts/Audit links) |
| Staff blocked from accounts/audit/settings/event creation | ✅ HTTP 403, automated test |
| Admin resets a staff password; old sessions/password invalid | ✅ browser + automated test |
| Staff deactivate/archive blocks login | ✅ automated test |
| Admin account protected from deactivation/archival | ✅ automated test |
| Public devotee flow with no login | ✅ browser (home opens directly) + automated booking test |
| Exactly three roles in seed data | ✅ single bootstrap admin, staff always `management`, no demo accounts |
