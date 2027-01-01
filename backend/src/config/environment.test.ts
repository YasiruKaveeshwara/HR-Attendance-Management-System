import assert from "node:assert/strict";
import test from "node:test";
import { parseEnvironment } from "./environment.js";

const validEnvironment = (): NodeJS.ProcessEnv => ({
  NODE_ENV: "development",
  PORT: "5000",
  API_PREFIX: "/api/v1",
  MONGODB_URI: "mongodb://127.0.0.1:27017/lesstaxi_hr",
  JWT_SECRET: "replace-with-a-local-random-secret-of-32-chars-minimum",
  JWT_ISSUER: "lesstaxi-hr-api",
  JWT_AUDIENCE: "lesstaxi-hr-web",
  JWT_EXPIRES_IN: "8h",
  FRONTEND_ORIGIN: "http://localhost:3000",
  APP_TIME_ZONE: "Asia/Colombo",
  COOKIE_NAME: "lt_session",
  COOKIE_SECURE: "false",
  COOKIE_SAME_SITE: "lax",
  BCRYPT_ROUNDS: "12",
  LOGIN_RATE_LIMIT_WINDOW_MS: "900000",
  LOGIN_RATE_LIMIT_MAX: "10",
});

test("parses valid configuration and converts typed values", () => {
  const environment = parseEnvironment(validEnvironment());

  assert.equal(environment.port, 5000);
  assert.equal(environment.cookieSecure, false);
  assert.equal(environment.appTimeZone, "Asia/Colombo");
});

test("applies documented defaults", () => {
  const input = validEnvironment();
  delete input.PORT;
  delete input.API_PREFIX;
  delete input.COOKIE_SECURE;
  delete input.COOKIE_SAME_SITE;
  delete input.BCRYPT_ROUNDS;
  delete input.LOGIN_RATE_LIMIT_WINDOW_MS;
  delete input.LOGIN_RATE_LIMIT_MAX;

  const environment = parseEnvironment(input);

  assert.equal(environment.port, 5000);
  assert.equal(environment.apiPrefix, "/api/v1");
  assert.equal(environment.cookieSecure, false);
  assert.equal(environment.cookieSameSite, "lax");
  assert.equal(environment.bcryptRounds, 12);
  assert.equal(environment.loginRateLimitWindowMs, 900000);
  assert.equal(environment.loginRateLimitMax, 10);
});

test("rejects missing required values without exposing secrets", () => {
  const input = validEnvironment();
  const secret = input.JWT_SECRET;
  delete input.MONGODB_URI;

  assert.throws(
    () => parseEnvironment(input),
    (error: unknown) =>
      error instanceof Error &&
      error.message.includes("MONGODB_URI") &&
      !error.message.includes(secret ?? ""),
  );
});

test("rejects short JWT secrets without echoing the secret", () => {
  const input = validEnvironment();
  const secret = "not-long-enough";
  input.JWT_SECRET = secret;

  assert.throws(
    () => parseEnvironment(input),
    (error: unknown) =>
      error instanceof Error &&
      error.message.includes("JWT_SECRET") &&
      !error.message.includes(secret),
  );
});

test("rejects invalid database URIs and non-origin frontend URLs", () => {
  const input = validEnvironment();
  input.MONGODB_URI = "not-a-mongodb-uri";
  input.FRONTEND_ORIGIN = "https://example.com/path";

  assert.throws(
    () => parseEnvironment(input),
    (error: unknown) =>
      error instanceof Error &&
      error.message.includes("MONGODB_URI") &&
      error.message.includes("FRONTEND_ORIGIN"),
  );
});

test("rejects ports outside the TCP port range", () => {
  const input = validEnvironment();
  input.PORT = "65536";

  assert.throws(() => parseEnvironment(input), /PORT/);
});

test("rejects unknown timezones", () => {
  const input = validEnvironment();
  input.APP_TIME_ZONE = "Not/A_Real_Zone";

  assert.throws(() => parseEnvironment(input), /APP_TIME_ZONE/);
});

test("requires secure cookies and HTTPS origins in production", () => {
  const input = validEnvironment();
  input.NODE_ENV = "production";

  assert.throws(
    () => parseEnvironment(input),
    (error: unknown) =>
      error instanceof Error &&
      error.message.includes("COOKIE_SECURE") &&
      error.message.includes("FRONTEND_ORIGIN"),
  );
});

test("rejects example secrets in production", () => {
  const input = validEnvironment();
  input.NODE_ENV = "production";
  input.COOKIE_SECURE = "true";
  input.FRONTEND_ORIGIN = "https://app.example.com";
  input.JWT_SECRET = "replace-with-a-random-secret-of-at-least-32-characters";
  input.SEED_ADMIN_NAME = "System Administrator";
  input.SEED_ADMIN_EMAIL = "admin@example.com";
  input.SEED_ADMIN_PASSWORD = "replace-with-a-local-admin-password";

  assert.throws(
    () => parseEnvironment(input),
    (error: unknown) =>
      error instanceof Error &&
      error.message.includes("JWT_SECRET") &&
      error.message.includes("SEED_ADMIN_PASSWORD"),
  );
});

test("accepts valid production cookie and origin settings", () => {
  const input = validEnvironment();
  input.NODE_ENV = "production";
  input.JWT_SECRET = "test-only-random-secret-with-more-than-32-characters";
  input.FRONTEND_ORIGIN = "https://app.example.com";
  input.COOKIE_SECURE = "true";

  const environment = parseEnvironment(input);

  assert.equal(environment.cookieSecure, true);
  assert.equal(environment.frontendOrigin, "https://app.example.com");
});

test("requires administrator seed settings to be provided together", () => {
  const input = validEnvironment();
  input.SEED_ADMIN_EMAIL = "admin@example.com";

  assert.throws(() => parseEnvironment(input), /SEED_ADMIN_NAME/);
});
