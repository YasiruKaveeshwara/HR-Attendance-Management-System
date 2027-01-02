import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { AttendanceSessionModel } from "../models/attendance-session.js";
import { UserModel } from "../models/user.js";
import { getMonthlyAttendanceReport } from "../services/report-service.js";

describe("monthly attendance aggregation", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("report_aggregation_test"));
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

  test("groups multiple completed sessions and keeps an active session in progress", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-AGGREGATE",
      fullName: "Aggregate Employee",
      email: "aggregate@example.com",
      passwordHash: "$2b$10$test-only-placeholder-password-hash",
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

    const report = await getMonthlyAttendanceReport(
      String(employee._id),
      "2027-01",
      "Asia/Colombo",
    );

    expect(report.days).toHaveLength(1);
    expect(report.days[0].date).toBe("2027-01-02");
    expect(report.days[0].sessions).toHaveLength(3);
    expect(report.days[0].completedTotalMs).toBe(12600000);
    expect(report.monthlyTotalMs).toBe(12600000);
    expect(report.days[0].sessions[2]).toMatchObject({
      status: "ACTIVE",
      durationMs: null,
    });
  });

  test("returns an empty report for a month with no sessions", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-EMPTY-MONTH",
      fullName: "Empty Month",
      email: "empty-month@example.com",
      passwordHash: "$2b$10$test-only-placeholder-password-hash",
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });

    const report = await getMonthlyAttendanceReport(
      String(employee._id),
      "2027-03",
      "UTC",
    );

    expect(report.days).toEqual([]);
    expect(report.monthlyTotalMs).toBe(0);
  });

  test("excludes boundary and other-employee sessions", async () => {
    const employee = await UserModel.create({
      employeeCode: "EMP-BOUNDARY-REPORT",
      fullName: "Boundary Report",
      email: "boundary-report@example.com",
      passwordHash: "$2b$10$test-only-placeholder-password-hash",
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: false,
    });
    const other = await UserModel.create({
      employeeCode: "EMP-OTHER-REPORT",
      fullName: "Other Report",
      email: "other-report@example.com",
      passwordHash: "$2b$10$test-only-placeholder-password-hash",
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    await AttendanceSessionModel.create([
      {
        employee: employee._id,
        checkInAt: new Date("2026-12-31T18:29:59.000Z"),
        checkOutAt: new Date("2026-12-31T18:30:00.000Z"),
      },
      {
        employee: employee._id,
        checkInAt: new Date("2027-01-31T17:30:00.000Z"),
        checkOutAt: new Date("2027-01-31T18:30:00.000Z"),
      },
      {
        employee: other._id,
        checkInAt: new Date("2027-01-15T08:00:00.000Z"),
        checkOutAt: new Date("2027-01-15T09:00:00.000Z"),
      },
    ]);

    const report = await getMonthlyAttendanceReport(
      String(employee._id),
      "2027-01",
      "Asia/Colombo",
    );

    expect(report.employee.isActive).toBe(false);
    expect(report.days).toHaveLength(1);
    expect(report.days[0].completedTotalMs).toBe(3600000);
    expect(report.monthlyTotalMs).toBe(3600000);
  });
});
