import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "@jest/globals";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { UserModel } from "../models/user.js";
import { createEmployeeRouter } from "../routes/employees.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "employee-profile-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createProfileApp = () =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouters: [
      createEmployeeRouter({
        token: tokenOptions,
        cookieName: "lt_session",
        bcryptRounds: 10,
      }),
    ],
  });

describe("employee profile endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("employee_profile_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("returns a safe active employee profile", async () => {
    const admin = await UserModel.create({
      fullName: "Profile Admin",
      email: "profile-admin@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      employeeCode: "EMP-PROFILE",
      fullName: "Profile Employee",
      email: "profile-employee@example.com",
      phone: "+94 77 123 4567",
      department: "Engineering",
      designation: "Engineer",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      isActive: true,
      mustChangePassword: true,
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const response = await request(createProfileApp())
      .get(`/api/v1/admin/employees/${employee._id}`)
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: String(employee._id),
      employeeCode: "EMP-PROFILE",
      fullName: "Profile Employee",
      email: "profile-employee@example.com",
      isActive: true,
      mustChangePassword: true,
    });
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain("temporaryPassword");
  });

  test("rejects invalid, missing, and admin-target IDs safely", async () => {
    const admin = await UserModel.create({
      fullName: "Profile Admin",
      email: "profile-admin-2@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const app = createProfileApp();

    const invalid = await request(app)
      .get("/api/v1/admin/employees/not-an-object-id")
      .set("Cookie", `lt_session=${token}`);
    const missing = await request(app)
      .get(`/api/v1/admin/employees/${new mongoose.Types.ObjectId()}`)
      .set("Cookie", `lt_session=${token}`);
    const adminTarget = await request(app)
      .get(`/api/v1/admin/employees/${admin._id}`)
      .set("Cookie", `lt_session=${token}`);

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");
    expect(adminTarget.status).toBe(404);
    expect(adminTarget.body.error.code).toBe("NOT_FOUND");
  });

  test("rejects employee-role callers", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-PROFILE-CALLER",
      fullName: "Profile Caller",
      email: "profile-caller@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const target = await UserModel.create({
      employeeCode: "EMP-PROFILE-TARGET",
      fullName: "Profile Target",
      email: "profile-target@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createProfileApp())
      .get(`/api/v1/admin/employees/${target._id}`)
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(403);
  });
});
