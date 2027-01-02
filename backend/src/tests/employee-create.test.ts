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
import {
  connectDatabase,
  disconnectDatabase,
} from "../config/database.js";
import { UserModel } from "../models/user.js";
import { createEmployeeRouter } from "../routes/employees.js";
import { hashPassword, comparePassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "employee-create-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createEmployeeApp = () =>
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

const validEmployee = {
  fullName: "New Employee",
  email: "NEW.EMPLOYEE@example.com",
  phone: "+94 77 123 4567",
  department: "Engineering",
  designation: "Software Engineer",
};

describe("employee create endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("employee_create_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("allows only an active administrator to create employees", async () => {
    const admin = await UserModel.create({
      fullName: "Create Admin",
      email: "create-admin@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      fullName: "Wrong Role",
      email: "wrong-role@example.com",
      passwordHash: await hashPassword("Employee-password-123", 10),
      role: "EMPLOYEE",
      employeeCode: "EMP-WRONG",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const app = createEmployeeApp();

    const employeeToken = signAuthToken(
      String(employee._id),
      "EMPLOYEE",
      tokenOptions,
    );
    const forbidden = await request(app)
      .post("/api/v1/admin/employees")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${employeeToken}`)
      .send(validEmployee);

    const adminToken = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const created = await request(app)
      .post("/api/v1/admin/employees")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${adminToken}`)
      .send(validEmployee);

    expect(forbidden.status).toBe(403);
    expect(created.status).toBe(201);
  });

  test("creates a normalized employee, hash, unique code, and one-time password", async () => {
    const admin = await UserModel.create({
      fullName: "Create Admin",
      email: "create-admin-2@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const response = await request(createEmployeeApp())
      .post("/api/v1/admin/employees")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send(validEmployee);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      fullName: "New Employee",
      email: "new.employee@example.com",
      role: "EMPLOYEE",
      isActive: true,
      mustChangePassword: true,
    });
    expect(response.body.data.employeeCode).toMatch(/^EMP-[A-F0-9]{6}$/);
    expect(response.body.data.temporaryPassword).toMatch(
      /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{16}$/,
    );
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");

    const stored = await UserModel.findById(response.body.data.id).select(
      "+passwordHash",
    );
    expect(stored?.employeeCode).toBe(response.body.data.employeeCode);
    expect(stored?.passwordHash).not.toBe(
      response.body.data.temporaryPassword,
    );
    await expect(
      comparePassword(response.body.data.temporaryPassword, stored?.passwordHash ?? ""),
    ).resolves.toBe(true);
  });

  test("rejects duplicate emails and unknown fields", async () => {
    const admin = await UserModel.create({
      fullName: "Create Admin",
      email: "create-admin-3@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    await UserModel.create({
      fullName: "Existing Employee",
      email: "existing@example.com",
      passwordHash: await hashPassword("Existing-password-123", 10),
      role: "EMPLOYEE",
      employeeCode: "EMP-EXIST",
      department: "Engineering",
      designation: "Engineer",
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const app = createEmployeeApp();

    const duplicate = await request(app)
      .post("/api/v1/admin/employees")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({ ...validEmployee, email: " EXISTING@example.com " });
    const forbiddenField = await request(app)
      .post("/api/v1/admin/employees")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({ ...validEmployee, role: "ADMIN" });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("CONFLICT");
    expect(forbiddenField.status).toBe(400);
    expect(forbiddenField.body.error.code).toBe("VALIDATION_ERROR");
  });
});
