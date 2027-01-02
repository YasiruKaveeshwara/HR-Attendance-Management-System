# Database Design

## `users`

One collection represents administrators and employees.

Key fields:

- `_id`: MongoDB ObjectId.
- `employeeCode`: Backend-generated for employees; absent for administrators.
- `fullName`: Trimmed required name.
- `email`: Trimmed lowercase unique email.
- `phone`: Optional or required according to the approved form implementation.
- `department`, `designation`: Employee profile fields.
- `passwordHash`: Bcrypt hash, excluded from normal API and query results.
- `role`: `ADMIN` or `EMPLOYEE`.
- `isActive`: Account state.
- `mustChangePassword`: Temporary-password state.
- `createdAt`, `updatedAt`: Mongoose timestamps.

Indexes:

- Unique normalized email.
- Partial unique employee code for string values.

## `attendance_sessions`

One document represents one work session.

Key fields:

- `_id`: MongoDB ObjectId.
- `employee`: Reference to `users._id`.
- `checkInAt`: Backend-generated UTC timestamp.
- `checkOutAt`: Present only after checkout.
- `createdAt`, `updatedAt`: Mongoose timestamps.
- Duration is derived from the check-in and checkout timestamps; it is not stored separately.

Indexes:

- `{ employee: 1, checkInAt: -1 }` for history and reports.
- Unique partial `{ employee: 1 }` index where `checkOutAt` does not exist.

The partial index prevents concurrent or duplicate active sessions. Checkout uses a conditional update that matches the authenticated employee and an active record.
