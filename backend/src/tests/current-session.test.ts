import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "@jest/globals";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { UserModel } from "../models/user.js";
import { createAuthRouter } from "../routes/auth.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "current-session-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const cookieOptions = {
  name: "lt_session",
  secure: true,
  sameSite: "lax" as const,
  lifetimeSeconds: 28800,
};

const createSessionApp = () =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouter: createAuthRouter({
      token: tokenOptions,
      cookie: cookieOptions,
      loginRateLimitWindowMs: 900000,
      loginRateLimitMax: 10,
      bcryptRounds: 10,
    }),
  });

describe("current session endpoints", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("current_session_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("returns safe current-user fields for an active session", async () => {
    const user = await UserModel.create({
      fullName: "Session Employee",
      email: "session@example.com",
      passwordHash: await hashPassword("Session-password-123", 10),
      role: "EMPLOYEE",
      employeeCode: "EMP-SESSION",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: true,
    });
    const token = signAuthToken(String(user._id), "EMPLOYEE", tokenOptions);

    const response = await request(createSessionApp())
      .get("/api/v1/auth/me")
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        id: String(user._id),
        role: "EMPLOYEE",
        isActive: true,
        mustChangePassword: true,
        employeeCode: "EMP-SESSION",
      },
    });
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain(token);
  });

  test("rejects /auth/me without a valid cookie", async () => {
    const missing = await request(createSessionApp()).get("/api/v1/auth/me");
    const invalid = await request(createSessionApp())
      .get("/api/v1/auth/me")
      .set("Cookie", "lt_session=invalid");

    expect(missing.status).toBe(401);
    expect(invalid.status).toBe(401);
  });

  test("clears the authentication cookie on logout even when already logged out", async () => {
    const loggedOutResponse = await request(createSessionApp())
      .post("/api/v1/auth/logout")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1");
    const setCookieHeader = loggedOutResponse.headers["set-cookie"];
    const cookieHeader = Array.isArray(setCookieHeader)
      ? setCookieHeader.join("; ")
      : (setCookieHeader ?? "");

    expect(loggedOutResponse.status).toBe(200);
    expect(loggedOutResponse.body).toEqual({
      success: true,
      data: { loggedOut: true },
    });
    expect(cookieHeader).toContain("lt_session=");
    expect(cookieHeader).toContain("Expires=");
    expect(cookieHeader).toContain("Path=/");
  });

  test("logout is not dependent on a valid JWT", async () => {
    const response = await request(createSessionApp())
      .post("/api/v1/auth/logout")
      .set("Cookie", "lt_session=invalid")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1");

    expect(response.status).toBe(200);
  });
});
