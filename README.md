# Mini HR & Attendance Management System

Internal HR and attendance application for administrators and employees. The repository contains separate Next.js frontend and Express backend applications.

## Prerequisites

- Node.js 24 or 26
- npm 11 or later

The Node.js major version is recorded in `.nvmrc`. Frontend and backend dependencies have separate npm lockfiles.

## Install dependencies

Run each command from the repository root:

```powershell
cd frontend
npm ci
cd ../backend
npm ci
```

## Backend environment

Before starting the backend, copy `backend/.env.example` to `backend/.env`.
The example contains placeholders and is for local development only; replace
the JWT and seed-admin passwords with private values before running locally.
Never commit `backend/.env` or use example credentials in production.
The configured MongoDB server must be running and reachable before the backend
can start; the example URI targets a local MongoDB service.

PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
```

Unix shell:

```sh
cp backend/.env.example backend/.env
```

`MONGODB_URI`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_EXPIRES_IN`,
`FRONTEND_ORIGIN`, `APP_TIME_ZONE`, and `COOKIE_NAME` are required. The server
validates configuration before listening and reports invalid variable names
without printing their values. `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, and
`SEED_ADMIN_PASSWORD` are optional as a group and must be configured together.
Other settings have development defaults documented in the example file.

| Variable                     | Requiredness                                                        | Purpose / deployment configuration                                                          |
| ---------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `NODE_ENV`                   | Optional; defaults to `development`                                 | Set to `production` in the backend host environment.                                        |
| `PORT`                       | Optional; defaults to `5000`                                        | Backend listener port; set in the backend host environment if assigned by the host.         |
| `API_PREFIX`                 | Optional; defaults to `/api/v1`                                     | API route prefix.                                                                           |
| `MONGODB_URI`                | Required                                                            | MongoDB connection URI; configure as a backend host secret.                                 |
| `JWT_SECRET`                 | Required; minimum 32 characters                                     | JWT signing secret; generate a random value and configure as a backend host secret.         |
| `JWT_ISSUER`                 | Required                                                            | Expected JWT issuer identifier.                                                             |
| `JWT_AUDIENCE`               | Required                                                            | Expected JWT audience identifier.                                                           |
| `JWT_EXPIRES_IN`             | Required                                                            | JWT lifetime, such as `8h`.                                                                 |
| `FRONTEND_ORIGIN`            | Required                                                            | Exact frontend origin allowed by the backend; use the deployed HTTPS origin in production.  |
| `APP_TIME_ZONE`              | Required                                                            | Valid IANA timezone used for organization-local dates.                                      |
| `COOKIE_NAME`                | Required                                                            | Name of the authentication cookie.                                                          |
| `COOKIE_SECURE`              | Optional; defaults to `false`                                       | Must be `true` in production.                                                               |
| `COOKIE_SAME_SITE`           | Optional; defaults to `lax`                                         | Cookie policy: `lax`, `strict`, or `none`.                                                  |
| `BCRYPT_ROUNDS`              | Optional; defaults to `12`                                          | Bcrypt work factor, accepted range 10-16.                                                   |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | Optional; defaults to `900000`                                      | Login rate-limit window in milliseconds.                                                    |
| `LOGIN_RATE_LIMIT_MAX`       | Optional; defaults to `10`                                          | Maximum login attempts per rate-limit window.                                               |
| `SEED_ADMIN_NAME`            | Optional, but required with the other seed variables if any are set | Initial administrator name.                                                                 |
| `SEED_ADMIN_EMAIL`           | Optional, but required with the other seed variables if any are set | Initial administrator email.                                                                |
| `SEED_ADMIN_PASSWORD`        | Optional, but required with the other seed variables if any are set | Initial administrator password (minimum 12 characters); configure as a backend host secret. |

## Run locally

Open two terminals from the repository root.

Frontend terminal:

```powershell
cd frontend
npm run dev
```

Backend terminal:

```powershell
cd backend
npm run dev
```

The frontend runs on `http://localhost:3000`. The backend listens on port `5000` by default and requires a successful MongoDB connection before it starts accepting HTTP requests. API routes will be added in later implementation steps.

Authentication sessions use an HttpOnly cookie shared by the login and logout
paths. Local development uses the configured frontend origin and a non-secure
cookie; production must use HTTPS and same-site cookie/domain deployment
topology. Custom subdomains under one registrable domain are preferred.

Cookie-authenticated state-changing requests must send `X-CSRF-Token: 1` and
must use the exact configured `FRONTEND_ORIGIN`. The backend rejects foreign
origins and mutations missing the custom header. This header is not a token;
it is paired with exact-origin and CORS checks as request-protection defence.

## Application commands

Run these scripts from the respective application directory (`frontend/` or `backend/`):

| Command             | Purpose                                |
| ------------------- | -------------------------------------- |
| `npm run dev`       | Start the development server           |
| `npm run build`     | Create the production build            |
| `npm start`         | Start the production build             |
| `npm run lint`      | Run ESLint                             |
| `npm run typecheck` | Run TypeScript without emitting output |
| `npm test`          | Run the application test suite         |

Use `npm ci` in each application directory to install exactly the versions in its lockfile.
The backend uses Jest for `npm test`; the frontend uses Vitest.

## Seed the initial administrator

From `backend/`, configure `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, and
`SEED_ADMIN_PASSWORD` in `backend/.env`, then run:

```powershell
npm run seed:admin
```

The command is safe to run repeatedly. It creates the active administrator only
when the normalized email does not already exist and never overwrites an existing
password. Rotate the seed password after first login and remove the seed password
from local shell history when practical.
