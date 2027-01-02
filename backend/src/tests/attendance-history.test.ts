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
import { AttendanceSessionModel } from "../models/attendance-session.js";
import { UserModel } from "../models/user.js";
import { createAttendanceRouter } from "../routes/attendance.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "attendance-history-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createHistoryApp = () =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouters: [
      createAttendanceRouter({
        token: tokenOptions,
        cookieName: "lt_session",
        appTimeZone: "Asia/Colombo",
      }),
    ],
  });

describe("employee attendance history", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("attendance_history_test"));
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

  test("returns newest-first employee sessions with bounded pagination", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-HISTORY",
      fullName: "History Employee",
      email: "history@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    await AttendanceSessionModel.create([
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-01T03:00:00.000Z"),
        checkOutAt: new Date("2027-01-01T04:00:00.000Z"),
      },
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-02T03:00:00.000Z"),
        checkOutAt: new Date("2027-01-02T05:00:00.000Z"),
      },
    ]);
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createHistoryApp())
      .get("/api/v1/attendance/me/history?page=1&limit=1")
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.sessions).toHaveLength(1);
    expect(response.body.data.sessions[0].status).toBe("COMPLETED");
    expect(response.body.data.sessions[0].durationMs).toBe(7200000);
    expect(response.body.data.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });
  });

  test("isolates history from another employee and submitted employee ID", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-HISTORY-A",
      fullName: "History A",
      email: "history-a@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const other = await UserModel.create({
      employeeCode: "EMP-HISTORY-B",
      fullName: "History B",
      email: "history-b@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    await AttendanceSessionModel.create([
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-02T03:00:00.000Z"),
      },
      {
        employee: other._id,
        checkInAt: new Date("2027-01-02T04:00:00.000Z"),
      },
    ]);
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createHistoryApp())
      .get(`/api/v1/attendance/me/history?employeeId=${other._id}`)
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(400);
  });

  test("filters inclusive local dates and rejects invalid ranges", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-HISTORY-DATE",
      fullName: "History Date",
      email: "history-date@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    await AttendanceSessionModel.create([
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-01T18:30:00.000Z"),
        checkOutAt: new Date("2027-01-01T19:30:00.000Z"),
      },
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-03T18:30:00.000Z"),
        checkOutAt: new Date("2027-01-03T19:30:00.000Z"),
      },
    ]);
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);
    const app = createHistoryApp();

    const filtered = await request(app)
      .get("/api/v1/attendance/me/history?from=2027-01-02&to=2027-01-02")
      .set("Cookie", `lt_session=${token}`);
    const invalid = await request(app)
      .get("/api/v1/attendance/me/history?from=2027-02-30")
      .set("Cookie", `lt_session=${token}`);
    const reversed = await request(app)
      .get("/api/v1/attendance/me/history?from=2027-01-03&to=2027-01-01")
      .set("Cookie", `lt_session=${token}`);

    expect(filtered.status).toBe(200);
    expect(filtered.body.data.sessions).toHaveLength(1);
    expect(invalid.status).toBe(400);
    expect(reversed.status).toBe(400);
  });
});
