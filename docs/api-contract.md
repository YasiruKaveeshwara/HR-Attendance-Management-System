# API Contract

All endpoints use `/api/v1`, JSON request and response bodies, and the following success envelope:

```json
{
  "success": true,
  "data": {},
  "message": "Optional message"
}
```

Errors use:

```json
{
  "success": false,
  "error": {
    "code": "STABLE_ERROR_CODE",
    "message": "Safe human-readable message",
    "details": [
      {
        "field": "fieldName",
        "code": "STABLE_FIELD_ERROR_CODE"
      }
    ]
  }
}
```

`details` is omitted when an error has no field-specific information. Error
codes are stable identifiers; clients must not infer behavior from messages.
Validation details identify an invalid field and stable validation code without
returning the submitted value.

## Endpoint groups

### Health

`GET /api/v1/health` is a liveness check and returns:

```json
{
  "success": true,
  "data": {
    "status": "ok"
  }
}
```

This endpoint confirms the HTTP process is responsive. It is not a readiness
check and does not indicate MongoDB availability.

| Group                   | Endpoints                                        | Access                          |
| ----------------------- | ------------------------------------------------ | ------------------------------- |
| Authentication          | Login, logout, current user, password change     | Public/authenticated as defined |
| Employee administration | Create, list/search, profile, update, deactivate | `ADMIN`                         |
| Attendance              | Check-in, check-out, today, personal history     | `EMPLOYEE`                      |
| Reporting               | Monthly employee attendance report               | `ADMIN`                         |

## Authentication

- Login is public and rate-limited.
- The JWT is delivered in an HttpOnly authentication cookie.
- Logout clears the authentication cookie.
- `/auth/me` returns safe current-user state.
- Password change is allowed for temporary-password users.

All state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require
`X-CSRF-Token: 1` and an exact `Origin` matching `FRONTEND_ORIGIN`. Safe
methods do not require this header.

`POST /api/v1/auth/login` accepts `email` and `password`. Successful responses
use the standard success envelope and include safe user details plus
`mustChangePassword`; the JWT is not included in JSON.

`GET /api/v1/auth/me` requires a valid active session and returns safe current-user
fields. `POST /api/v1/auth/logout` is idempotent and clears the authentication
cookie; it does not depend on the JWT remaining valid.

`POST /api/v1/auth/change-password` requires authentication and accepts
`currentPassword` and `newPassword`. The new password must contain at least 12
characters and must not be reused. Success clears `mustChangePassword`.

`POST /api/v1/admin/employees` requires an active `ADMIN` session and accepts
`fullName`, `email`, optional `phone`, `department`, and `designation`. It
creates an active employee with `mustChangePassword=true` and returns the
generated employee code plus the one-time temporary password.

`GET /api/v1/admin/employees` requires an active `ADMIN` session and accepts
`search`, `status` (`active`, `inactive`, or `all`), `page`, and `limit`
(maximum 100). It returns safe employee DTOs and bounded pagination metadata.

`GET /api/v1/admin/employees/:employeeId` requires an active `ADMIN` session,
accepts a valid MongoDB ObjectId, and returns one employee profile. Missing
employees and admin targets use the same 404 response.

`PATCH /api/v1/admin/employees/:employeeId` requires an active `ADMIN` session
and accepts only `fullName`, `email`, `phone`, `department`, and `designation`.
It rejects empty bodies, forbidden security fields, duplicate emails, and
missing/non-employee targets.

`PATCH /api/v1/admin/employees/:employeeId/deactivate` requires an active
`ADMIN` session and soft-deactivates an employee. It returns 409 if the employee
has an active attendance session and is repeat-safe after deactivation.

## Authorization

- Protected endpoints verify the current account against the database.
- Admin routes require `ADMIN`.
- Personal attendance routes derive identity from the authenticated user.
- Temporary-password users cannot call ordinary application endpoints.
- Deactivated accounts cannot use protected APIs.

## Mandatory attendance behavior

- Check-in and check-out have no client-provided timestamp or employee identity.
- A second active check-in is rejected.
- Checkout without an active session is rejected.
- Multiple completed sessions may exist on one local day.

`POST /api/v1/attendance/check-in` requires an active `EMPLOYEE` whose
password change is complete. It accepts no fields and creates the session using
the backend server timestamp. A second active session returns
`ATTENDANCE_ALREADY_ACTIVE`.

`POST /api/v1/attendance/check-out` requires an active `EMPLOYEE` session and
accepts no fields. It atomically closes exactly one active session and returns
the checkout timestamp and completed duration in milliseconds.

`GET /api/v1/attendance/me/today` requires an active `EMPLOYEE` session and
returns the organization-local date, active session, completed sessions, and
completed total in milliseconds. Active elapsed time is excluded from the total.

`GET /api/v1/attendance/me/history` requires an active `EMPLOYEE` session and
accepts `page`, `limit` (maximum 100), and inclusive organization-local
`from`/`to` date keys. Records are sorted newest check-in first and are filtered
only to the authenticated employee.

## Reporting

The report endpoint accepts a MongoDB employee ID and `YYYY-MM` month. It returns the employee summary, timezone, local daily sessions, completed daily totals, and monthly completed total.

`GET /api/v1/admin/reports/attendance?employeeId=<id>&month=YYYY-MM` requires
an active `ADMIN` session. The response includes safe employee details,
`timezone`, `days` with local-date session details and daily totals, and
`monthlyTotalMs`. Active sessions have `durationMs: null` and are not included
in finalized totals. Inactive employees remain reportable historically.
