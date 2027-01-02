import { describe, expect, test } from "@jest/globals";
import express from "express";
import request from "supertest";
import {
  clearAuthCookie,
  setAuthCookie,
  type AuthCookieOptions,
} from "../utils/cookie.js";
import {
  AuthTokenError,
  getAuthTokenLifetimeSeconds,
  signAuthToken,
  verifyAuthToken,
  type AuthTokenOptions,
} from "../utils/token.js";

const tokenOptions: AuthTokenOptions = {
  secret: "test-secret-long-enough-for-jwt-signing",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "1h",
};

const cookieOptions: AuthCookieOptions = {
  name: "lt_session",
  secure: true,
  sameSite: "lax",
  lifetimeSeconds: getAuthTokenLifetimeSeconds("1h"),
};

describe("authentication helpers", () => {
  test("signs and verifies a token with subject and role claims", () => {
    const token = signAuthToken("employee-1", "EMPLOYEE", tokenOptions);
    const claims = verifyAuthToken(token, tokenOptions);

    expect(claims.sub).toBe("employee-1");
    expect(claims.role).toBe("EMPLOYEE");
    expect(claims.iss).toBe(tokenOptions.issuer);
    expect(claims.aud).toBe(tokenOptions.audience);
  });

  test("rejects a token signed with a different secret", () => {
    const token = signAuthToken("employee-1", "EMPLOYEE", tokenOptions);

    expect(() =>
      verifyAuthToken(token, {
        ...tokenOptions,
        secret: "a-different-test-secret-for-verification",
      }),
    ).toThrow(AuthTokenError);
  });

  test("rejects wrong issuer and audience", () => {
    const token = signAuthToken("employee-1", "EMPLOYEE", tokenOptions);

    expect(() =>
      verifyAuthToken(token, { ...tokenOptions, issuer: "wrong-issuer" }),
    ).toThrow(AuthTokenError);
    expect(() =>
      verifyAuthToken(token, { ...tokenOptions, audience: "wrong-audience" }),
    ).toThrow(AuthTokenError);
  });

  test("rejects expired tokens", () => {
    const expiredToken = signAuthToken("employee-1", "EMPLOYEE", {
      ...tokenOptions,
      expiresIn: "1s",
    });

    return new Promise<void>((resolve, reject) => {
      setTimeout(() => {
        try {
          expect(() => verifyAuthToken(expiredToken, tokenOptions)).toThrow(
            AuthTokenError,
          );
          resolve();
        } catch (error) {
          reject(error);
        }
      }, 1100);
    });
  });

  test("sets a secure HttpOnly cookie and never exposes the token in JSON", async () => {
    const app = express();
    app.get("/set-cookie", (_request, response) => {
      setAuthCookie(response, "token-for-test-only", cookieOptions);
      response.json({ success: true });
    });

    const response = await request(app).get("/set-cookie");
    const setCookieHeader = response.headers["set-cookie"];
    const setCookie = Array.isArray(setCookieHeader)
      ? setCookieHeader.join("; ")
      : (setCookieHeader ?? "");

    expect(response.body).toEqual({ success: true });
    expect(JSON.stringify(response.body)).not.toContain("token-for-test-only");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Lax");
  });

  test("clears the cookie using the shared cookie name and path", async () => {
    const app = express();
    app.get("/clear-cookie", (_request, response) => {
      clearAuthCookie(response, cookieOptions);
      response.json({ success: true });
    });

    const response = await request(app).get("/clear-cookie");
    const setCookieHeader = response.headers["set-cookie"];
    const setCookie = Array.isArray(setCookieHeader)
      ? setCookieHeader.join("; ")
      : (setCookieHeader ?? "");

    expect(setCookie).toContain("lt_session=");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("Expires=");
  });

  test("parses configured duration units for cookie lifetime", () => {
    expect(getAuthTokenLifetimeSeconds("30s")).toBe(30);
    expect(getAuthTokenLifetimeSeconds("15m")).toBe(900);
    expect(getAuthTokenLifetimeSeconds("8h")).toBe(28800);
    expect(getAuthTokenLifetimeSeconds("7d")).toBe(604800);
  });
});
