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
import { createAttendanceRouter } from "../routes/attendance.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "attendance-check-out-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createCheckOutApp = () =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouters: [
      createAttendanceRouter({
        token: tokenOptions,
        cookieName: "lt_session",
      }),
    ],
  });

describe("employee check-out endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("check_out_test"));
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

  test("atomically completes an active session and returns duration", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-CHECKOUT",
      fullName: "Check Out Employee",
      email: "check-out@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    await AttendanceSessionModel.create({
      employee: employee._id,
      checkInAt: new Date(Date.now() - 3600000),
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createCheckOutApp())
      .post("/api/v1/attendance/check-out")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      employeeId: String(employee._id),
      status: "COMPLETED",
    });
    expect(response.body.data.durationMs).toBeGreaterThanOrEqual(3600000);
  });

  test("rejects repeat checkout and untrusted checkout fields", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-CHECKOUT-REPEAT",
      fullName: "Repeat Check Out",
      email: "check-out-repeat@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    await AttendanceSessionModel.create({
      employee: employee._id,
      checkInAt: new Date(Date.now() - 1000),
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);
    const app = createCheckOutApp();

    const first = await request(app)
      .post("/api/v1/attendance/check-out")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({});
    const repeat = await request(app)
      .post("/api/v1/attendance/check-out")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({});
    const untrusted = await request(app)
      .post("/api/v1/attendance/check-out")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({
        employeeId: new mongoose.Types.ObjectId().toString(),
        checkOutAt: "2020-01-01T00:00:00.000Z",
      });

    expect(first.status).toBe(200);
    expect(repeat.status).toBe(409);
    expect(repeat.body.error.code).toBe("ATTENDANCE_NOT_ACTIVE");
    expect(untrusted.status).toBe(400);
  });

  test("allows only one concurrent checkout call to succeed", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-CHECKOUT-CONCURRENT",
      fullName: "Concurrent Check Out",
      email: "check-out-concurrent@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    await AttendanceSessionModel.create({
      employee: employee._id,
      checkInAt: new Date(Date.now() - 1000),
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);
    const app = createCheckOutApp();

    const [first, second] = await Promise.all([
      request(app)
        .post("/api/v1/attendance/check-out")
        .set("Origin", "https://app.example.com")
        .set("X-CSRF-Token", "1")
        .set("Cookie", `lt_session=${token}`)
        .send({}),
      request(app)
        .post("/api/v1/attendance/check-out")
        .set("Origin", "https://app.example.com")
        .set("X-CSRF-Token", "1")
        .set("Cookie", `lt_session=${token}`)
        .send({}),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
  });
});
