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
import { createEmployeeRouter } from "../routes/employees.js";
import { hashPassword } from "../utils/password.js";
import { signAuthToken } from "../utils/token.js";

const tokenOptions = {
  secret: "attendance-state-machine-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "8h",
};

const createStateApp = () =>
  createApp({
    frontendOrigin: "https://app.example.com",
    apiRouters: [
      createAttendanceRouter({
        token: tokenOptions,
        cookieName: "lt_session",
        appTimeZone: "Asia/Colombo",
      }),
      createEmployeeRouter({
        token: tokenOptions,
        cookieName: "lt_session",
        bcryptRounds: 10,
      }),
    ],
  });

const mutationHeaders = (token: string) => ({
  Origin: "https://app.example.com",
  "X-CSRF-Token": "1",
  Cookie: `lt_session=${token}`,
});

describe("attendance state machine and concurrency", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("attendance_state_machine_test"));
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

  test("supports check-in, checkout, and a second same-day completed session", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-STATE",
      fullName: "State Employee",
      email: "state@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);
    const app = createStateApp();

    const firstCheckIn = await request(app)
      .post("/api/v1/attendance/check-in")
      .set(mutationHeaders(token))
      .send({});
    const duplicateCheckIn = await request(app)
      .post("/api/v1/attendance/check-in")
      .set(mutationHeaders(token))
      .send({});
    const firstCheckOut = await request(app)
      .post("/api/v1/attendance/check-out")
      .set(mutationHeaders(token))
      .send({});
    const repeatCheckOut = await request(app)
      .post("/api/v1/attendance/check-out")
      .set(mutationHeaders(token))
      .send({});
    const secondCheckIn = await request(app)
      .post("/api/v1/attendance/check-in")
      .set(mutationHeaders(token))
      .send({});
    const secondCheckOut = await request(app)
      .post("/api/v1/attendance/check-out")
      .set(mutationHeaders(token))
      .send({});

    expect(firstCheckIn.status).toBe(201);
    expect(duplicateCheckIn.status).toBe(409);
    expect(firstCheckOut.status).toBe(200);
    expect(repeatCheckOut.status).toBe(409);
    expect(secondCheckIn.status).toBe(201);
    expect(secondCheckOut.status).toBe(200);
    expect(
      await AttendanceSessionModel.countDocuments({ employee: employee._id }),
    ).toBe(2);
    expect(
      await AttendanceSessionModel.countDocuments({
        employee: employee._id,
        checkOutAt: { $exists: true },
      }),
    ).toBe(2);
  });

  test("allows only one simultaneous check-in and one simultaneous checkout", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-STATE-CONCURRENT",
      fullName: "Concurrent Employee",
      email: "state-concurrent@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
      mustChangePassword: false,
    });
    const token = signAuthToken(String(employee._id), "EMPLOYEE", tokenOptions);
    const app = createStateApp();

    const checkIns = await Promise.all([
      request(app)
        .post("/api/v1/attendance/check-in")
        .set(mutationHeaders(token))
        .send({}),
      request(app)
        .post("/api/v1/attendance/check-in")
        .set(mutationHeaders(token))
        .send({}),
    ]);
    expect(checkIns.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);

    const checkOuts = await Promise.all([
      request(app)
        .post("/api/v1/attendance/check-out")
        .set(mutationHeaders(token))
        .send({}),
      request(app)
        .post("/api/v1/attendance/check-out")
        .set(mutationHeaders(token))
        .send({}),
    ]);
    expect(checkOuts.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
  });

  test("allows two employees to transition concurrently and blocks deactivation while active", async () => {
    const admin = await UserModel.create({
      fullName: "State Admin",
      email: "state-admin@example.com",
      passwordHash: await hashPassword("Admin-password-123", 10),
      role: "ADMIN",
      isActive: true,
    });
    const firstEmployee = await UserModel.create({
      employeeCode: "EMP-STATE-A",
      fullName: "State A",
      email: "state-a@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const secondEmployee = await UserModel.create({
      employeeCode: "EMP-STATE-B",
      fullName: "State B",
      email: "state-b@example.com",
      passwordHash: await hashPassword("Temporary-password-123", 10),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const app = createStateApp();
    const firstToken = signAuthToken(
      String(firstEmployee._id),
      "EMPLOYEE",
      tokenOptions,
    );
    const secondToken = signAuthToken(
      String(secondEmployee._id),
      "EMPLOYEE",
      tokenOptions,
    );

    const checkIns = await Promise.all([
      request(app)
        .post("/api/v1/attendance/check-in")
        .set(mutationHeaders(firstToken))
        .send({}),
      request(app)
        .post("/api/v1/attendance/check-in")
        .set(mutationHeaders(secondToken))
        .send({}),
    ]);
    expect(checkIns.map((response) => response.status)).toEqual([201, 201]);

    const adminToken = signAuthToken(String(admin._id), "ADMIN", tokenOptions);
    const deactivation = await request(app)
      .patch(`/api/v1/admin/employees/${firstEmployee._id}/deactivate`)
      .set(mutationHeaders(adminToken))
      .send({});

    expect(deactivation.status).toBe(409);
    expect(await UserModel.findById(firstEmployee._id)).toMatchObject({
      isActive: true,
    });

    const checkOuts = await Promise.all([
      request(app)
        .post("/api/v1/attendance/check-out")
        .set(mutationHeaders(firstToken))
        .send({}),
      request(app)
        .post("/api/v1/attendance/check-out")
        .set(mutationHeaders(secondToken))
        .send({}),
    ]);
    expect(checkOuts.map((response) => response.status)).toEqual([200, 200]);
  });
});
