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
  secret: "today-attendance-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createTodayApp = () =>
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

describe("today attendance endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("today_attendance_test"));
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

  test("returns empty data when the employee has no sessions", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-TODAY-EMPTY",
      fullName: "Empty Today",
      email: "today-empty@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createTodayApp())
      .get("/api/v1/attendance/me/today")
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      activeSession: null,
      completedSessions: [],
      completedTotalMs: 0,
    });
  });

  test("sums multiple completed sessions and excludes active elapsed time", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-TODAY-MULTI",
      fullName: "Multiple Today",
      email: "today-multi@example.com",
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
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createTodayApp())
      .get("/api/v1/attendance/me/today")
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.completedSessions).toHaveLength(2);
    expect(response.body.data.completedTotalMs).toBe(12600000);
    expect(response.body.data.activeSession).toMatchObject({
      status: "ACTIVE",
      employeeId: String(employee._id),
    });
  });

  test("excludes sessions outside the local-day boundary and another employee", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-TODAY-BOUNDARY",
      fullName: "Boundary Today",
      email: "today-boundary@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const otherEmployee = await UserModel.create({
      employeeCode: "EMP-TODAY-OTHER",
      fullName: "Other Today",
      email: "today-other@example.com",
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
        checkInAt: new Date("2027-01-01T18:29:59.000Z"),
        checkOutAt: new Date("2027-01-01T18:30:00.000Z"),
      },
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-01T18:30:00.000Z"),
        checkOutAt: new Date("2027-01-01T19:30:00.000Z"),
      },
      {
        employee: otherEmployee._id,
        checkInAt: new Date("2027-01-01T20:00:00.000Z"),
        checkOutAt: new Date("2027-01-01T21:00:00.000Z"),
      },
    ]);
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createTodayApp())
      .get("/api/v1/attendance/me/today")
      .set("Cookie", `lt_session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.completedSessions).toHaveLength(1);
    expect(response.body.data.completedTotalMs).toBe(3600000);
  });
});
