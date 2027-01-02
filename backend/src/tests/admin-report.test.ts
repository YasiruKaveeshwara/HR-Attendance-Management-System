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
import { createReportRouter } from "../routes/reports.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "admin-report-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createReportApp = () =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouters: [
      createReportRouter({
        token: tokenOptions,
        cookieName: "lt_session",
        appTimeZone: "Asia/Colombo",
      }),
    ],
  });

describe("admin monthly report endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("admin_report_test"));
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

  test("returns correct totals and active/completed sessions to an admin", async () => {
    const admin = await UserModel.create({
      fullName: "Report Admin",
      email: "report-api-admin@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      employeeCode: "EMP-REPORT-API",
      fullName: "Report API Employee",
      email: "report-api-employee@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    await AttendanceSessionModel.create([
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-02T03:00:00.000Z"),
        checkOutAt: new Date("2027-01-02T04:00:00.000Z"),
      },
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-02T05:00:00.000Z"),
        checkOutAt: new Date("2027-01-02T07:30:00.000Z"),
      },
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-02T08:00:00.000Z"),
      },
    ]);
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const response = await request(createReportApp())
      .get(
        `/api/v1/admin/reports/attendance?employeeId=${employee._id}&month=2027-01`,
      )
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      month: "2027-01",
      timezone: "Asia/Colombo",
      monthlyTotalMs: 12600000,
      employee: {
        id: String(employee._id),
        employeeCode: "EMP-REPORT-API",
        isActive: true,
      },
    });
    expect(response.body.data.days[0].sessions).toHaveLength(3);
    expect(response.body.data.days[0].sessions[2].durationMs).toBeNull();
  });

  test("forbids employees and validates employee/month query values", async () => {
    const admin = await UserModel.create({
      fullName: "Report Admin",
      email: "report-api-admin-2@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      employeeCode: "EMP-REPORT-FORBIDDEN",
      fullName: "Report Forbidden",
      email: "report-api-forbidden@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const app = createReportApp();
    const employeeToken = signAuthToken(
      String(employee._id),
      "EMPLOYEE",
      tokenOptions,
    );
    const adminToken = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const forbidden = await request(app)
      .get(
        `/api/v1/admin/reports/attendance?employeeId=${employee._id}&month=2027-01`,
      )
      .set("Cookie", `lt_session=${employeeToken}`);
    const invalidMonth = await request(app)
      .get(
        `/api/v1/admin/reports/attendance?employeeId=${employee._id}&month=2027-13`,
      )
      .set("Cookie", `lt_session=${adminToken}`);
    const invalidEmployee = await request(app)
      .get(
        "/api/v1/admin/reports/attendance?employeeId=not-an-id&month=2027-01",
      )
      .set("Cookie", `lt_session=${adminToken}`);

    expect(forbidden.status).toBe(403);
    expect(invalidMonth.status).toBe(400);
    expect(invalidEmployee.status).toBe(400);
  });

  test("includes inactive employees and their historical report", async () => {
    const admin = await UserModel.create({
      fullName: "Report Admin",
      email: "report-api-admin-3@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const inactive = await UserModel.create({
      employeeCode: "EMP-REPORT-INACTIVE",
      fullName: "Inactive Report",
      email: "report-api-inactive@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: false,
    });
    await AttendanceSessionModel.create({
      employee: inactive._id,
      checkInAt: new Date("2027-01-02T03:00:00.000Z"),
      checkOutAt: new Date("2027-01-02T04:00:00.000Z"),
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);

    const response = await request(createReportApp())
      .get(
        `/api/v1/admin/reports/attendance?employeeId=${inactive._id}&month=2027-01`,
      )
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.employee.isActive).toBe(false);
    expect(response.body.data.monthlyTotalMs).toBe(3600000);
  });

  test("returns 404 for missing employee targets", async () => {
    const admin = await UserModel.create({
      fullName: "Report Admin",
      email: "report-api-admin-4@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const token = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const missingId = new mongoose.Types.ObjectId();

    const response = await request(createReportApp())
      .get(
        `/api/v1/admin/reports/attendance?employeeId=${missingId}&month=2027-01`,
      )
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(404);
  });
});
