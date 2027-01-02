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

const tokenOptions = {
  secret: "login-test-secret-at-least-32-characters",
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

const createLoginApp = (max = 10) =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouter: createAuthRouter({
      token: tokenOptions,
      cookie: cookieOptions,
      loginRateLimitWindowMs: 900000,
      loginRateLimitMax: max,
      bcryptRounds: 10,
    }),
  });

describe("login endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("login_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("logs in an administrator and sets a secure HttpOnly cookie", async () => {
    await UserModel.create({
      fullName: "Login Administrator",
      email: "admin-login@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });

    const response = await request(createLoginApp())
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        email: " ADMIN-LOGIN@EXAMPLE.COM ",
        password: "Admin-password-123",
      });
    const setCookie = response.headers["set-cookie"];
    const cookieHeader = Array.isArray(setCookie)
      ? setCookie.join("; ")
      : (setCookie ?? "");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        role: "ADMIN",
        mustChangePassword: false,
        email: "admin-login@example.com",
      },
      message: "Login successful.",
    });
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain("password");
    expect(cookieHeader).toContain("lt_session=");
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("Secure");
  });

  test("logs in an employee and reports mandatory password change", async () => {
    await UserModel.create({
      fullName: "Login Employee",
      email: "employee-login@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      employeeCode: "EMP-LOGIN",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: true,
    });

    const response = await request(createLoginApp())
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        email: "employee-login@example.com",
        password: "Temporary-password-123",
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      role: "EMPLOYEE",
      mustChangePassword: true,
    });
  });

  test("uses a generic credential error for unknown email and wrong password", async () => {
    await UserModel.create({
      fullName: "Known User",
      email: "known@example.com",
      passwordHash: await hashPassword("Known-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });

    const unknown = await request(createLoginApp())
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({ email: "unknown@example.com", password: "Any-password-123" });
    const wrong = await request(createLoginApp())
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({ email: "known@example.com", password: "Wrong-password-123" });

    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(wrong.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  test("rejects inactive accounts", async () => {
    await UserModel.create({
      fullName: "Inactive Login",
      email: "inactive-login@example.com",
      passwordHash: await hashPassword("Inactive-password-123", 10),
      role: "EMPLOYEE",
      employeeCode: "EMP-INACTIVE",
      department: "Support",
      designation: "Employee",
      isActive: false,
    });

    const response = await request(createLoginApp())
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        email: "inactive-login@example.com",
        password: "Inactive-password-123",
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  test("validates login fields and returns field-level issues", async () => {
    const response = await request(createLoginApp())
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({ email: "not-an-email", password: "", extra: true });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  test("rate-limits repeated login attempts", async () => {
    const app = createLoginApp(2);
    const payload = {
      email: "unknown@example.com",
      password: "Any-password-123",
    };

    await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send(payload);
    await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send(payload);
    const limited = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send(payload);

    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("TOO_MANY_REQUESTS");
  });
});
