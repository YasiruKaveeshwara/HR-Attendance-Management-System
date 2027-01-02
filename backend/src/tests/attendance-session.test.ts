import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "@jest/globals";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { AttendanceSessionModel } from "../models/attendance-session.js";

describe("AttendanceSession model", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("attendance_session_test"));
    await AttendanceSessionModel.init();
  });

  afterEach(async () => {
    await AttendanceSessionModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("stores an active session without a checkout timestamp", async () => {
    const session = await AttendanceSessionModel.create({
      employee: new mongoose.Types.ObjectId(),
      checkInAt: new Date("2027-01-01T08:00:00.000Z"),
    });

    expect(session.checkOutAt).toBeUndefined();
    expect(session.toObject()).not.toHaveProperty("checkOutAt");
    expect(session.createdAt).toBeInstanceOf(Date);
    expect(session.updatedAt).toBeInstanceOf(Date);
  });

  test("rejects checkout timestamps earlier than check-in", async () => {
    const session = new AttendanceSessionModel({
      employee: new mongoose.Types.ObjectId(),
      checkInAt: new Date("2027-01-01T08:00:00.000Z"),
      checkOutAt: new Date("2027-01-01T07:59:59.999Z"),
    });

    await expect(session.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        checkOutAt: expect.objectContaining({ name: "ValidatorError" }),
      },
    });
  });

  test("requires active sessions to omit checkout rather than store null", async () => {
    const session = new AttendanceSessionModel({
      employee: new mongoose.Types.ObjectId(),
      checkInAt: new Date("2027-01-01T08:00:00.000Z"),
    });
    session.set("checkOutAt", null);

    await expect(session.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        checkOutAt: expect.objectContaining({ name: "ValidatorError" }),
      },
    });
  });

  test("enforces one active session per employee", async () => {
    const employee = new mongoose.Types.ObjectId();
    await AttendanceSessionModel.create({
      employee,
      checkInAt: new Date("2027-01-01T08:00:00.000Z"),
    });

    await expect(
      AttendanceSessionModel.create({
        employee,
        checkInAt: new Date("2027-01-01T09:00:00.000Z"),
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  test("allows a new session after checkout and for another employee", async () => {
    const employee = new mongoose.Types.ObjectId();
    await AttendanceSessionModel.create({
      employee,
      checkInAt: new Date("2027-01-01T08:00:00.000Z"),
      checkOutAt: new Date("2027-01-01T12:00:00.000Z"),
    });

    const nextSession = await AttendanceSessionModel.create({
      employee,
      checkInAt: new Date("2027-01-01T13:00:00.000Z"),
    });
    const otherEmployeeSession = await AttendanceSessionModel.create({
      employee: new mongoose.Types.ObjectId(),
      checkInAt: new Date("2027-01-01T08:00:00.000Z"),
    });

    expect(nextSession.checkOutAt).toBeUndefined();
    expect(otherEmployeeSession.employee).not.toEqual(employee);
  });
});
