import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { AttendanceSessionModel } from "../models/attendance-session.js";
import {
  calculateCompletedDurationMs,
  getAttendanceStatus,
  getLocalDayBounds,
} from "../utils/attendance.js";

export interface CheckInResult {
  id: string;
  employeeId: string;
  checkInAt: Date;
  status: "ACTIVE";
}

export interface CheckOutResult {
  id: string;
  employeeId: string;
  checkInAt: Date;
  checkOutAt: Date;
  durationMs: number;
  status: "COMPLETED";
}

export interface TodayAttendanceSession {
  id: string;
  employeeId: string;
  checkInAt: Date;
  checkOutAt?: Date;
  durationMs: number;
  status: "ACTIVE" | "COMPLETED";
}

export interface TodayAttendanceSummary {
  date: string;
  activeSession: TodayAttendanceSession | null;
  completedSessions: TodayAttendanceSession[];
  completedTotalMs: number;
}

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

export const checkInEmployee = async (
  employeeId: string,
  now: Date = new Date(),
): Promise<CheckInResult> => {
  if (Number.isNaN(now.getTime())) {
    throw new AppError(
      500,
      ERROR_CODES.internalServerError,
      "The server could not generate a valid attendance timestamp.",
    );
  }

  const activeSession = await AttendanceSessionModel.exists({
    employee: employeeId,
    checkOutAt: { $exists: false },
  });
  if (activeSession !== null) {
    throw new AppError(
      409,
      ERROR_CODES.attendanceAlreadyActive,
      "An active attendance session already exists.",
    );
  }

  try {
    const session = await AttendanceSessionModel.create({
      employee: employeeId,
      checkInAt: now,
    });

    return {
      id: String(session._id),
      employeeId: String(session.employee),
      checkInAt: session.checkInAt,
      status: getAttendanceStatus(session) as "ACTIVE",
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        ERROR_CODES.attendanceAlreadyActive,
        "An active attendance session already exists.",
      );
    }
    throw error;
  }
};

export const checkOutEmployee = async (
  employeeId: string,
  now: Date = new Date(),
): Promise<CheckOutResult> => {
  if (Number.isNaN(now.getTime())) {
    throw new AppError(
      500,
      ERROR_CODES.internalServerError,
      "The server could not generate a valid attendance timestamp.",
    );
  }

  const session = await AttendanceSessionModel.findOneAndUpdate(
    {
      employee: employeeId,
      checkOutAt: { $exists: false },
    },
    { $set: { checkOutAt: now } },
    { returnDocument: "after", runValidators: true },
  ).lean();

  if (session === null) {
    throw new AppError(
      409,
      ERROR_CODES.attendanceNotActive,
      "No active attendance session exists.",
    );
  }

  const durationMs = calculateCompletedDurationMs(
    session.checkInAt,
    session.checkOutAt,
  );

  return {
    id: String(session._id),
    employeeId: String(session.employee),
    checkInAt: session.checkInAt,
    checkOutAt: session.checkOutAt!,
    durationMs,
    status: "COMPLETED",
  };
};

export const getTodayAttendance = async (
  employeeId: string,
  timeZone: string,
  now: Date = new Date(),
): Promise<TodayAttendanceSummary> => {
  const bounds = getLocalDayBounds(now, timeZone);
  const sessions = await AttendanceSessionModel.find({
    employee: employeeId,
    checkInAt: { $gte: bounds.startUtc, $lt: bounds.endUtc },
  })
    .sort({ checkInAt: 1 })
    .lean();

  let activeSession: TodayAttendanceSession | null = null;
  const completedSessions: TodayAttendanceSession[] = [];
  let completedTotalMs = 0;

  for (const session of sessions) {
    const status = getAttendanceStatus(session);
    if (status === "ACTIVE") {
      activeSession = {
        id: String(session._id),
        employeeId: String(session.employee),
        checkInAt: session.checkInAt,
        durationMs: 0,
        status: "ACTIVE",
      };
      continue;
    }

    const durationMs = calculateCompletedDurationMs(
      session.checkInAt,
      session.checkOutAt,
    );
    completedTotalMs += durationMs;
    completedSessions.push({
      id: String(session._id),
      employeeId: String(session.employee),
      checkInAt: session.checkInAt,
      checkOutAt: session.checkOutAt,
      durationMs,
      status: "COMPLETED",
    });
  }

  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const dateValues: Record<string, string> = {};
  for (const part of dateParts) {
    if (part.type === "year" || part.type === "month" || part.type === "day") {
      dateValues[part.type] = part.value;
    }
  }

  return {
    date: `${dateValues.year}-${dateValues.month}-${dateValues.day}`,
    activeSession,
    completedSessions,
    completedTotalMs,
  };
};
