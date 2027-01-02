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
import { AttendanceSessionModel } from "../models/attendance-session.js";
import { UserModel } from "../models/user.js";
import { createEmployeeRouter } from "../routes/employees.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "employee-deactivate-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createDeactivationApp = () =>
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

describe("employee deactivation endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("employee_deactivation_test"));
    await Promise.all([UserModel.init(), AttendanceSessionModel.init()]);
  });

  afterEach(async () => {
    await AttendanceSessionModel.deleteMany({});
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("deactivates an employee without deleting attendance history and is repeat-safe", async () => {
    const admin = await UserModel.create({
      fullName: "Deactivation Admin",
      email: "deactivation-admin@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      employeeCode: "EMP-DEACTIVATE",
      fullName: "Inactive Candidate",
      email: "inactive-candidate@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    await AttendanceSessionModel.create({
      employee: employee._id,
      checkInAt: new Date("2027-01-02T08:00:00.000Z"),
      checkOutAt: new Date("2027-01-02T12:00:00.000Z"),
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const app = createDeactivationApp();

    const first = await request(app)
      .patch(`/api/v1/admin/employees/${employee._id}/deactivate`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`);
    const repeat = await request(app)
      .patch(`/api/v1/admin/employees/${employee._id}/deactivate`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`);

    expect(first.status).toBe(200);
    expect(first.body.data.isActive).toBe(false);
    expect(repeat.status).toBe(200);
    expect(
      await AttendanceSessionModel.countDocuments({ employee: employee._id }),
    ).toBe(1);
    expect(
      await UserModel.findById(employee._id).select("isActive"),
    ).toMatchObject({
      isActive: false,
    });
  });

  test("rejects deactivation while an active session exists", async () => {
    const admin = await UserModel.create({
      fullName: "Deactivation Admin",
      email: "deactivation-admin-2@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      employeeCode: "EMP-ACTIVE-SESSION",
      fullName: "Active Employee",
      email: "active-session@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    await AttendanceSessionModel.create({
      employee: employee._id,
      checkInAt: new Date("2027-01-02T08:00:00.000Z"),
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const response = await request(createDeactivationApp())
      .patch(`/api/v1/admin/employees/${employee._id}/deactivate`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
    expect(await UserModel.findById(employee._id)).toMatchObject({
      isActive: true,
    });
  });

  test("rejects missing, admin-target, and invalid IDs safely", async () => {
    const admin = await UserModel.create({
      fullName: "Deactivation Admin",
      email: "deactivation-admin-3@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const app = createDeactivationApp();

    const invalid = await request(app)
      .patch("/api/v1/admin/employees/not-an-id/deactivate")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`);
    const missing = await request(app)
      .patch(
        `/api/v1/admin/employees/${new mongoose.Types.ObjectId()}/deactivate`,
      )
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`);
    const adminTarget = await request(app)
      .patch(`/api/v1/admin/employees/${admin._id}/deactivate`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`);

    expect(invalid.status).toBe(400);
    expect(missing.status).toBe(404);
    expect(adminTarget.status).toBe(404);
  });

  test("an old employee token fails protected API lookup after deactivation", async () => {
    const admin = await UserModel.create({
      fullName: "Deactivation Admin",
      email: "deactivation-admin-4@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      employeeCode: "EMP-OLD-TOKEN",
      fullName: "Old Token Employee",
      email: "old-token@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const adminToken = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const employeeToken = signAuthToken(
      String(employee._id),
      "EMPLOYEE",
      tokenOptions,
    );
    const app = createDeactivationApp();

    await request(app)
      .patch(`/api/v1/admin/employees/${employee._id}/deactivate`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${adminToken}`);

    const oldTokenRequest = await request(app)
      .get("/api/v1/admin/employees")
      .set("Cookie", `lt_session=${employeeToken}`);

    expect(oldTokenRequest.status).toBe(401);
  });
});
