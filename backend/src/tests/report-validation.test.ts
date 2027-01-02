import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import { monthlyReportQuerySchema } from "../schemas/report.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { UserModel } from "../models/user.js";
import {
  parseReportMonth,
  resolveMonthlyReportTarget,
} from "../services/report-service.js";
import { getLocalMonthBoundsForMonth } from "../utils/attendance.js";

describe("monthly report validation", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("report_validation_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("accepts exact YYYY-MM input and rejects invalid formats/months", () => {
    expect(
      monthlyReportQuerySchema.safeParse({
        employeeId: "507f1f77bcf86cd799439011",
        month: "2027-01",
      }).success,
    ).toBe(true);
    expect(
      monthlyReportQuerySchema.safeParse({
        employeeId: "not-an-id",
        month: "2027-13",
      }).success,
    ).toBe(false);
    expect(() => parseReportMonth("2027-13")).toThrow();
  });

  test("calculates timezone-aware month boundaries across year and leap-year changes", () => {
    const february = getLocalMonthBoundsForMonth(2024, 2, "Asia/Colombo");
    const december = getLocalMonthBoundsForMonth(2026, 12, "UTC");

    expect(february.startUtc.toISOString()).toBe("2024-01-31T18:30:00.000Z");
    expect(february.endUtc.toISOString()).toBe("2024-02-29T18:30:00.000Z");
    expect(december.startUtc.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(december.endUtc.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  test("resolves active and inactive employees for historical reporting", async () => {
    const active = await UserModel.create({
      employeeCode: "EMP-REPORT-A",
      fullName: "Active Report",
      email: "report-active@example.com",
      passwordHash: await hashPasswordForTest(),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });
    const inactive = await UserModel.create({
      employeeCode: "EMP-REPORT-I",
      fullName: "Inactive Report",
      email: "report-inactive@example.com",
      passwordHash: await hashPasswordForTest(),
      role: "EMPLOYEE",
      department: "Engineering",
      designation: "Engineer",
      isActive: false,
    });

    const activeResult = await resolveMonthlyReportTarget(
      String(active._id),
      "2027-01",
      "Asia/Colombo",
    );
    const inactiveResult = await resolveMonthlyReportTarget(
      String(inactive._id),
      "2027-01",
      "Asia/Colombo",
    );

    expect(activeResult.employee.isActive).toBe(true);
    expect(inactiveResult.employee.isActive).toBe(false);
    expect(inactiveResult.bounds.startUtc.toISOString()).toBe(
      "2026-12-31T18:30:00.000Z",
    );
  });

  test("rejects missing and admin targets safely", async () => {
    const admin = await UserModel.create({
      fullName: "Report Admin",
      email: "report-admin@example.com",
      passwordHash: await hashPasswordForTest(),
      role: "ADMIN",
    });

    await expect(
      resolveMonthlyReportTarget(
        "507f1f77bcf86cd799439011",
        "2027-01",
        "Asia/Colombo",
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      resolveMonthlyReportTarget(String(admin._id), "2027-01", "Asia/Colombo"),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

const hashPasswordForTest = async (): Promise<string> =>
  "$2b$10$test-only-not-a-real-password-hash-placeholder";
