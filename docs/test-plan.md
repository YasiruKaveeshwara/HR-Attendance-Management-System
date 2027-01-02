# Test Plan

## Backend unit tests

- Password hashing/comparison and temporary-password generation.
- Employee-code generation.
- Timezone month boundaries and duration calculation.
- Report aggregation and duration formatting.
- Safe DTO mapping.

## Backend integration tests

- Unique email and employee-code indexes.
- Active-session partial unique index.
- Employee creation and deactivation.
- Check-in/check-out and multiple sessions per day.
- Monthly report aggregation.
- Repeated state transitions and concurrent check-in/check-out constraints.

## API tests

- Missing, invalid, and expired authentication.
- Admin and employee authorization.
- Password-change policy.
- Cross-employee attendance isolation.
- Request validation and forbidden fields.
- Login rate limiting.
- Cross-origin mutation protection.
- Safe response bodies.

## Frontend tests

- Login validation and role routing.
- Mandatory password-change flow.
- Employee creation and credential dialog.
- Check-in/check-out states.
- History and report loading, empty, error, and result states.

## End-to-end tests

The critical workflow covers:

1. Admin login.
2. Employee creation and temporary credential display.
3. Employee login and mandatory password change.
4. Two same-day work sessions.
5. Personal history verification.
6. Administrator monthly report verification.
7. Employee denial of admin routes and another employee's data.
