import { describe, expect, test } from "@jest/globals";
import {
  AttendanceTimeError,
  calculateCompletedDurationMs,
  getAttendanceStatus,
  getLocalDayBounds,
  getLocalMonthBounds,
} from "../utils/attendance.js";

describe("attendance time utilities", () => {
  test("calculates a Sri Lanka local day in UTC boundaries", () => {
    const bounds = getLocalDayBounds(
      new Date("2027-03-01T10:00:00.000Z"),
      "Asia/Colombo",
    );

    expect(bounds.startUtc.toISOString()).toBe("2027-02-28T18:30:00.000Z");
    expect(bounds.endUtc.toISOString()).toBe("2027-03-01T18:30:00.000Z");
  });

  test("handles leap-day month boundaries in UTC", () => {
    const bounds = getLocalMonthBounds(
      new Date("2024-02-29T12:00:00.000Z"),
      "UTC",
    );

    expect(bounds.startUtc.toISOString()).toBe("2024-02-01T00:00:00.000Z");
    expect(bounds.endUtc.toISOString()).toBe("2024-03-01T00:00:00.000Z");
  });

  test("handles a DST day boundary with the correct 23-hour duration", () => {
    const bounds = getLocalDayBounds(
      new Date("2027-03-14T12:00:00.000Z"),
      "America/New_York",
    );

    expect(bounds.startUtc.toISOString()).toBe("2027-03-14T05:00:00.000Z");
    expect(bounds.endUtc.toISOString()).toBe("2027-03-15T04:00:00.000Z");
  });

  test("maps active and completed attendance states", () => {
    expect(getAttendanceStatus({})).toBe("ACTIVE");
    expect(
      getAttendanceStatus({ checkOutAt: new Date("2027-01-02T12:00:00Z") }),
    ).toBe("COMPLETED");
  });

  test("calculates completed duration in milliseconds and zero for active sessions", () => {
    const checkIn = new Date("2027-01-02T08:00:00.000Z");
    const checkOut = new Date("2027-01-02T12:30:15.250Z");

    expect(calculateCompletedDurationMs(checkIn, checkOut)).toBe(16215250);
    expect(calculateCompletedDurationMs(checkIn)).toBe(0);
  });

  test("rejects corrupt timestamps and negative durations", () => {
    expect(() =>
      calculateCompletedDurationMs(
        new Date("invalid"),
        new Date("2027-01-02T12:00:00.000Z"),
      ),
    ).toThrow(AttendanceTimeError);
    expect(() =>
      calculateCompletedDurationMs(
        new Date("2027-01-02T12:00:00.000Z"),
        new Date("2027-01-02T11:59:59.999Z"),
      ),
    ).toThrow(AttendanceTimeError);
  });
});
