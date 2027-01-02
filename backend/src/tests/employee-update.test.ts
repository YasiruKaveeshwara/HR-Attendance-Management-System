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
  secret: "employee-update-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createUpdateApp = () =>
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

describe("employee update endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("employee_update_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("updates only allowed fields and preserves security state", async () => {
    const admin = await UserModel.create({
      fullName: "Update Admin",
      email: "update-admin@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      employeeCode: "EMP-UPDATE",
      fullName: "Old Name",
      email: "old-update@example.com",
      phone: "0771234567",
      department: "Engineering",
      designation: "Engineer",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      isActive: true,
      mustChangePassword: true,
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const response = await request(createUpdateApp())
      .patch(`/api/v1/admin/employees/${employee._id}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({
        fullName: " Updated Name ",
        email: " UPDATED@EXAMPLE.COM ",
        designation: "Senior Engineer",
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: String(employee._id),
      employeeCode: "EMP-UPDATE",
      fullName: "Updated Name",
      email: "updated@example.com",
      designation: "Senior Engineer",
      role: "EMPLOYEE",
      isActive: true,
      mustChangePassword: true,
    });
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");

    const stored = await UserModel.findById(employee._id).select(
      "+passwordHash",
    );
    expect(stored?.employeeCode).toBe("EMP-UPDATE");
    expect(stored?.isActive).toBe(true);
    expect(stored?.mustChangePassword).toBe(true);
  });

  test("rejects duplicate email, empty payload, forbidden fields, and invalid targets", async () => {
    const admin = await UserModel.create({
      fullName: "Update Admin",
      email: "update-admin-2@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const first = await UserModel.create({
      employeeCode: "EMP-UPDATE-A",
      fullName: "First Employee",
      email: "first-update@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
    });
    await UserModel.create({
      employeeCode: "EMP-UPDATE-B",
      fullName: "Second Employee",
      email: "second-update@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const app = createUpdateApp();

    const duplicate = await request(app)
      .patch(`/api/v1/admin/employees/${first._id}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({ email: "SECOND-UPDATE@example.com" });
    const empty = await request(app)
      .patch(`/api/v1/admin/employees/${first._id}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({});
    const forbidden = await request(app)
      .patch(`/api/v1/admin/employees/${first._id}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({ role: "ADMIN", isActive: false });
    const missing = await request(app)
      .patch(`/api/v1/admin/employees/${new mongoose.Types.ObjectId()}`)
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({ fullName: "Missing Employee" });

    expect(duplicate.status).toBe(409);
    expect(empty.status).toBe(400);
    expect(forbidden.status).toBe(400);
    expect(missing.status).toBe(404);
  });
});
