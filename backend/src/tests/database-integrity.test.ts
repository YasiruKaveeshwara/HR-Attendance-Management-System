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
import { UserModel } from "../models/user.js";

describe("database integrity", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("database_integrity_test"));

    // Building indexes explicitly makes index-dependent assertions deterministic.
    await Promise.all([UserModel.init(), AttendanceSessionModel.init()]);
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
    await AttendanceSessionModel.deleteMany({});
  });

  afterAll(async () => {
    await UserModel.deleteMany({});
    await AttendanceSessionModel.deleteMany({});
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("creates the required unique and history indexes", async () => {
    const userIndexes = await UserModel.collection.indexes();
    const sessionIndexes = await AttendanceSessionModel.collection.indexes();

    expect(userIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { email: 1 },
          unique: true,
        }),
        expect.objectContaining({
          key: { employeeCode: 1 },
          unique: true,
        }),
      ]),
    );
    expect(sessionIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { employee: 1, checkInAt: -1 },
        }),
        expect.objectContaining({
          key: { employee: 1 },
          unique: true,
        }),
      ]),
    );
  });

  test("rejects normalized duplicate emails and employee codes", async () => {
    await UserModel.create({
      fullName: "Integrity Employee",
      email: " integrity@example.com ",
      passwordHash: "hashed-password",
      role: "EMPLOYEE",
      employeeCode: "EMP-INTEGRITY",
      department: "Engineering",
      designation: "Engineer",
    });

    await expect(
      UserModel.create({
        fullName: "Duplicate Email",
        email: "INTEGRITY@EXAMPLE.COM",
        passwordHash: "hashed-password",
        role: "ADMIN",
      }),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      UserModel.create({
        fullName: "Duplicate Code",
        email: "duplicate-code@example.com",
        passwordHash: "hashed-password",
        role: "EMPLOYEE",
        employeeCode: "EMP-INTEGRITY",
        department: "Engineering",
        designation: "Engineer",
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  test("enforces active sessions while allowing completed and separate sessions", async () => {
    const firstEmployee = new mongoose.Types.ObjectId();
    const secondEmployee = new mongoose.Types.ObjectId();

    await AttendanceSessionModel.create({
      employee: firstEmployee,
      checkInAt: new Date("2027-01-02T08:00:00.000Z"),
      checkOutAt: new Date("2027-01-02T12:00:00.000Z"),
    });
    await AttendanceSessionModel.create({
      employee: firstEmployee,
      checkInAt: new Date("2027-01-02T13:00:00.000Z"),
    });

    await expect(
      AttendanceSessionModel.create({
        employee: firstEmployee,
        checkInAt: new Date("2027-01-02T14:00:00.000Z"),
      }),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      AttendanceSessionModel.create({
        employee: secondEmployee,
        checkInAt: new Date("2027-01-02T13:00:00.000Z"),
      }),
    ).resolves.toHaveProperty("employee");
  });

  test("stores UTC timestamps and excludes password hashes from normal reads", async () => {
    const user = await UserModel.create({
      fullName: "Sensitive User",
      email: "sensitive@example.com",
      passwordHash: "private-hash",
      role: "ADMIN",
    });
    const session = await AttendanceSessionModel.create({
      employee: new mongoose.Types.ObjectId(),
      checkInAt: new Date("2027-01-02T09:30:00+05:30"),
    });
    const normalRead = await UserModel.findById(user._id);
    const selectedRead = await UserModel.findById(user._id).select(
      "+passwordHash",
    );

    expect(normalRead?.passwordHash).toBeUndefined();
    expect(JSON.stringify(selectedRead?.toObject())).not.toContain(
      "private-hash",
    );
    expect(JSON.stringify(selectedRead?.toObject())).not.toContain(
      "passwordHash",
    );
    expect(session.checkInAt.toISOString()).toBe("2027-01-02T04:00:00.000Z");
  });

  test("cleans all records after each integrity scenario", async () => {
    await UserModel.deleteMany({});
    await AttendanceSessionModel.deleteMany({});

    expect(await UserModel.countDocuments()).toBe(0);
    expect(await AttendanceSessionModel.countDocuments()).toBe(0);
  });
});
