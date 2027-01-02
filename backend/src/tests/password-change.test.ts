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
  secret: "password-change-secret-at-least-32-chars",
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

const createPasswordApp = () =>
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

describe("mandatory password change", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("password_change_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("rejects wrong current password and invalid or reused replacements", async () => {
    const user = await UserModel.create({
      fullName: "Temporary Employee",
      email: "temporary@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      employeeCode: "EMP-TEMP",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: true,
    });
    const token = signAuthToken(String(user._id), "EMPLOYEE", tokenOptions);
    const app = createPasswordApp();

    const wrongCurrent = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", `lt_session=${token}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        currentPassword: "Wrong-password-123",
        newPassword: "Replacement-password-123",
      });
    const invalidNew = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", `lt_session=${token}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        currentPassword: "Temporary-password-123",
        newPassword: "short",
      });
    const reused = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", `lt_session=${token}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        currentPassword: "Temporary-password-123",
        newPassword: "Temporary-password-123",
      });

    expect(wrongCurrent.status).toBe(401);
    expect(wrongCurrent.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(invalidNew.status).toBe(400);
    expect(invalidNew.body.error.code).toBe("VALIDATION_ERROR");
    expect(reused.status).toBe(400);
    expect(reused.body.error.code).toBe("PASSWORD_NOT_CHANGED");
  });

  test("hashes once, clears mandatory state, and unlocks normal authentication", async () => {
    const user = await UserModel.create({
      fullName: "Temporary Employee",
      email: "temporary-success@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      employeeCode: "EMP-TEMP-SUCCESS",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: true,
    });
    const token = signAuthToken(String(user._id), "EMPLOYEE", tokenOptions);
    const app = createPasswordApp();

    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", `lt_session=${token}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        currentPassword: "Temporary-password-123",
        newPassword: "Replacement-password-123",
      });
    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `lt_session=${token}`);
    const oldLogin = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        email: "temporary-success@example.com",
        password: "Temporary-password-123",
      });
    const newLogin = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .send({
        email: "temporary-success@example.com",
        password: "Replacement-password-123",
      });

    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({
      id: String(user._id),
      mustChangePassword: false,
    });
    expect(JSON.stringify(changed.body)).not.toContain("passwordHash");
    expect(me.status).toBe(200);
    expect(me.body.data.mustChangePassword).toBe(false);
    expect(oldLogin.status).toBe(401);
    expect(newLogin.status).toBe(200);
  });
});
