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
import { createEmployeeRouter } from "../routes/employees.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "employee-list-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createListApp = () =>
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

describe("employee list endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("employee_list_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("lists active and inactive employees with pagination and safe DTOs", async () => {
    const admin = await UserModel.create({
      fullName: "List Admin",
      email: "list-admin@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    await UserModel.create([
      {
        employeeCode: "EMP-LIST-A",
        fullName: "Alice Example",
        email: "alice@example.com",
        passwordHash: await hashPassword("Temporary-password-123", 10),
        role: "EMPLOYEE",
        department: "Engineering",
        designation: "Engineer",
        isActive: true,
      },
      {
        employeeCode: "EMP-LIST-B",
        fullName: "Bob Example",
        email: "bob@example.com",
        passwordHash: await hashPassword("Temporary-password-123", 10),
        role: "EMPLOYEE",
        department: "Support",
        designation: "Support",
        isActive: false,
      },
    ]);
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const response = await request(createListApp())
      .get("/api/v1/admin/employees?page=1&limit=10")
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 2,
      totalPages: 1,
    });
    expect(response.body.data.employees).toHaveLength(2);
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
  });

  test("searches names case-insensitively and escapes regex characters", async () => {
    const admin = await UserModel.create({
      fullName: "List Admin",
      email: "list-admin-2@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    await UserModel.create([
      {
        employeeCode: "EMP-LIST-C",
        fullName: "Alice Example",
        email: "alice-2@example.com",
        passwordHash: await hashPassword("Temporary-password-123", 10),
        role: "EMPLOYEE",
        department: "Engineering",
        designation: "Engineer",
        isActive: true,
      },
      {
        employeeCode: "EMP-LIST-D",
        fullName: "Regex Person.*",
        email: "regex@example.com",
        passwordHash: await hashPassword("Temporary-password-123", 10),
        role: "EMPLOYEE",
        department: "Engineering",
        designation: "Engineer",
        isActive: true,
      },
    ]);
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const app = createListApp();

    const nameSearch = await request(app)
      .get("/api/v1/admin/employees?search=ALICE")
      .set("Cookie", `lt_session=${token}`);
    const escapedSearch = await request(app)
      .get("/api/v1/admin/employees?search=.%2A")
      .set("Cookie", `lt_session=${token}`);
    const noMatch = await request(app)
      .get("/api/v1/admin/employees?search=Nobody")
      .set("Cookie", `lt_session=${token}`);

    expect(nameSearch.body.data.employees).toHaveLength(1);
    expect(nameSearch.body.data.employees[0].fullName).toBe("Alice Example");
    expect(escapedSearch.body.data.employees).toHaveLength(1);
    expect(noMatch.body.data.employees).toHaveLength(0);
  });

  test("filters active state and rejects out-of-range pagination", async () => {
    const admin = await UserModel.create({
      fullName: "List Admin",
      email: "list-admin-3@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    await UserModel.create([
      {
        employeeCode: "EMP-LIST-E",
        fullName: "Active Person",
        email: "active-list@example.com",
        passwordHash: await hashPassword("Temporary-password-123", 10),
        role: "EMPLOYEE",
        department: "Engineering",
        designation: "Engineer",
        isActive: true,
      },
      {
        employeeCode: "EMP-LIST-F",
        fullName: "Inactive Person",
        email: "inactive-list@example.com",
        passwordHash: await hashPassword("Temporary-password-123", 10),
        role: "EMPLOYEE",
        department: "Engineering",
        designation: "Engineer",
        isActive: false,
      },
    ]);
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const app = createListApp();

    const active = await request(app)
      .get("/api/v1/admin/employees?status=active")
      .set("Cookie", `lt_session=${token}`);
    const inactive = await request(app)
      .get("/api/v1/admin/employees?status=inactive")
      .set("Cookie", `lt_session=${token}`);
    const invalidLimit = await request(app)
      .get("/api/v1/admin/employees?limit=101")
      .set("Cookie", `lt_session=${token}`);

    expect(active.body.data.employees).toHaveLength(1);
    expect(active.body.data.employees[0].isActive).toBe(true);
    expect(inactive.body.data.employees).toHaveLength(1);
    expect(inactive.body.data.employees[0].isActive).toBe(false);
    expect(invalidLimit.status).toBe(400);
  });
});
