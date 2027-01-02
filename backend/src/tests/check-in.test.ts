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
  secret: "attendance-check-in-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createCheckInApp = () =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouters: [
      createAttendanceRouter({
        token: tokenOptions,
        cookieName: "lt_session",
      }),
    ],
  });

describe("employee check-in endpoint", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("check_in_test"));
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

  test("creates a server-timestamped active session for the authenticated employee", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-CHECKIN",
      fullName: "Check In Employee",
      email: "check-in@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);

    const response = await request(createCheckInApp())
      .post("/api/v1/attendance/check-in")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({});

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      employeeId: String(employee._id),
      status: "ACTIVE",
    });
    expect(new Date(response.body.data.checkInAt).getTime()).not.toBeNaN();
    expect(response.body.data).not.toHaveProperty("checkOutAt");
  });

  test("rejects a second active check-in", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-CHECKIN-DUP",
      fullName: "Duplicate Check In",
      email: "check-in-duplicate@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);
    const app = createCheckInApp();

    const first = await request(app)
      .post("/api/v1/attendance/check-in")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({});
    const duplicate = await request(app)
      .post("/api/v1/attendance/check-in")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set("Cookie", `lt_session=${token}`)
      .send({});

    expect(first.status).toBe(201);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("ATTENDANCE_ALREADY_ACTIVE");
  });

  test("allows two employees to check in and rejects untrusted fields", async () => {
    const firstEmployee = await UserModel.create({
      employeeCode: "EMP-CHECKIN-A",
      fullName: "First Employee",
      email: "check-in-a@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const secondEmployee = await UserModel.create({
      employeeCode: "EMP-CHECKIN-B",
      fullName: "Second Employee",
      email: "check-in-b@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const app = createCheckInApp();

    const first = await request(app)
      .post("/api/v1/attendance/check-in")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set(
        "Cookie",
        `lt_session=${signAuthToken(String(firstEmployee._id), "EMPLOYEE", tokenOptions)}`,
      )
      .send({});
    const second = await request(app)
      .post("/api/v1/attendance/check-in")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set(
        "Cookie",
        `lt_session=${signAuthToken(String(secondEmployee._id), "EMPLOYEE", tokenOptions)}`,
      )
      .send({});
    const untrusted = await request(app)
      .post("/api/v1/attendance/check-in")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1")
      .set(
        "Cookie",
        `lt_session=${signAuthToken(String(firstEmployee._id), "EMPLOYEE", tokenOptions)}`,
      )
      .send({
        employeeId: String(secondEmployee._id),
        checkInAt: "2020-01-01T00:00:00.000Z",
      });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(untrusted.status).toBe(400);
  });
});
