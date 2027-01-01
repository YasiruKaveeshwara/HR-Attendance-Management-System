# System Architecture

## Overview

The application uses separate Next.js frontend and Express backend services with MongoDB persistence.

```text
Browser
  -> Next.js App Router / React / TypeScript
  -> HTTPS JSON API /api/v1
  -> Express routes and middleware
  -> Controllers
  -> Services
  -> Mongoose
  -> MongoDB: users, attendance_sessions
```

## Frontend

- App Router pages for authentication, administrator, and employee flows.
- Server Components for static structure where practical.
- Client Components for interactive forms and browser state.
- TanStack Query for server state.
- A centralized typed API client with credentialed cookie requests.
- Frontend route guards provide usability only; backend authorization is authoritative.

## Backend

- Express routes map HTTP methods and paths to middleware and controllers.
- Controllers handle HTTP concerns and call services.
- Services implement account and attendance business rules.
- Zod validates route parameters, query parameters, and request bodies.
- Authentication middleware loads current account state from MongoDB.
- Role and password-change middleware protect application endpoints.
- Central middleware returns the consistent success/error envelope.

## Data

- `users` stores both administrators and employees.
- `attendance_sessions` stores one work session per document.
- The backend derives durations and report totals from persisted timestamps.
- UTC is used for persistence; reporting and grouping use `APP_TIME_ZONE`.
