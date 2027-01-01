import { describe, expect, test } from "@jest/globals";
import {
  EnvironmentConfigurationError,
  parseEnvironment,
} from "../src/config/environment.js";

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

const getErrorMessage = (action: () => void): string => {
  try {
    action();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }

  throw new Error("Expected environment parsing to fail.");
};

describe("backend environment", () => {
  test("parses valid configuration and converts typed values", () => {
    const environment = parseEnvironment(validEnvironment());

    expect(environment).toMatchObject({
      port: 5000,
      cookieSecure: false,
      appTimeZone: "Asia/Colombo",
    });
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

    expect(environment).toMatchObject({
      port: 5000,
      apiPrefix: "/api/v1",
      cookieSecure: false,
      cookieSameSite: "lax",
      bcryptRounds: 12,
      loginRateLimitWindowMs: 900000,
      loginRateLimitMax: 10,
    });
  });

  test("rejects missing required values without exposing secrets", () => {
    const input = validEnvironment();
    const secret = input.JWT_SECRET ?? "";
    delete input.MONGODB_URI;

    const errorMessage = getErrorMessage(() => parseEnvironment(input));

    expect(errorMessage).toContain("MONGODB_URI");
    expect(errorMessage).not.toContain(secret);
  });

  test("rejects short JWT secrets without echoing the secret", () => {
    const input = validEnvironment();
    const secret = "not-long-enough";
    input.JWT_SECRET = secret;

    const errorMessage = getErrorMessage(() => parseEnvironment(input));

    expect(errorMessage).toContain("JWT_SECRET");
    expect(errorMessage).not.toContain(secret);
  });

  test("rejects invalid database URIs and non-origin frontend URLs", () => {
    const input = validEnvironment();
    input.MONGODB_URI = "not-a-mongodb-uri";
    input.FRONTEND_ORIGIN = "https://example.com/path";

    const errorMessage = getErrorMessage(() => parseEnvironment(input));

    expect(errorMessage).toContain("MONGODB_URI");
    expect(errorMessage).toContain("FRONTEND_ORIGIN");
  });

  test("rejects ports outside the TCP port range", () => {
    const input = validEnvironment();
    input.PORT = "65536";

    expect(() => parseEnvironment(input)).toThrow(/PORT/);
  });

  test("rejects unknown timezones", () => {
    const input = validEnvironment();
    input.APP_TIME_ZONE = "Not/A_Real_Zone";

    expect(() => parseEnvironment(input)).toThrow(/APP_TIME_ZONE/);
  });

  test("requires secure cookies and HTTPS origins in production", () => {
    const input = validEnvironment();
    input.NODE_ENV = "production";

    const errorMessage = getErrorMessage(() => parseEnvironment(input));

    expect(errorMessage).toContain("COOKIE_SECURE");
    expect(errorMessage).toContain("FRONTEND_ORIGIN");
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

    const errorMessage = getErrorMessage(() => parseEnvironment(input));

    expect(errorMessage).toContain("JWT_SECRET");
    expect(errorMessage).toContain("SEED_ADMIN_PASSWORD");
  });

  test("accepts valid production cookie and origin settings", () => {
    const input = validEnvironment();
    input.NODE_ENV = "production";
    input.JWT_SECRET = "test-only-random-secret-with-more-than-32-characters";
    input.FRONTEND_ORIGIN = "https://app.example.com";
    input.COOKIE_SECURE = "true";

    const environment = parseEnvironment(input);

    expect(environment.cookieSecure).toBe(true);
    expect(environment.frontendOrigin).toBe("https://app.example.com");
  });

  test("requires administrator seed settings to be provided together", () => {
    const input = validEnvironment();
    input.SEED_ADMIN_EMAIL = "admin@example.com";

    expect(() => parseEnvironment(input)).toThrow(/SEED_ADMIN_NAME/);
  });

  test("reports a short seed-admin password without echoing its value", () => {
    const input = validEnvironment();
    const password = "too-short";
    input.SEED_ADMIN_NAME = "System Administrator";
    input.SEED_ADMIN_EMAIL = "admin@example.com";
    input.SEED_ADMIN_PASSWORD = password;
    const errorMessage = getErrorMessage(() => parseEnvironment(input));

    expect(() => parseEnvironment(input)).toThrow(
      EnvironmentConfigurationError,
    );
    expect(errorMessage).toContain(
      "SEED_ADMIN_PASSWORD: must contain at least 12 characters",
    );
    expect(errorMessage).not.toContain(password);
  });
});
