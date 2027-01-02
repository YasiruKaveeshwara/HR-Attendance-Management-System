import mongoose from "mongoose";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { UserModel } from "../models/user.js";
import { AttendanceSessionModel } from "../models/attendance-session.js";
import type { LocalTimeBounds } from "../utils/attendance.js";
import {
  calculateCompletedDurationMs,
  getAttendanceStatus,
  getLocalDateParts,
  getLocalMonthBoundsForMonth,
} from "../utils/attendance.js";

export interface MonthlyReportTarget {
  id: string;
  employeeCode?: string;
  fullName: string;
  department?: string;
  designation?: string;
  isActive: boolean;
}

export interface MonthlyReportTargetResult {
  employee: MonthlyReportTarget;
  month: string;
  bounds: LocalTimeBounds;
}

export interface MonthlyReportSession {
  id: string;
  checkInAt: Date;
  checkOutAt?: Date;
  durationMs: number | null;
  status: "ACTIVE" | "COMPLETED";
}

export interface MonthlyReportDay {
  date: string;
  sessions: MonthlyReportSession[];
  completedTotalMs: number;
}

export interface MonthlyAttendanceReport {
  employee: MonthlyReportTarget;
  month: string;
  timezone: string;
  days: MonthlyReportDay[];
  monthlyTotalMs: number;
}

export const parseReportMonth = (
  month: string,
): { year: number; monthNumber: number } => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (match === null) {
    throw new AppError(
      400,
      ERROR_CODES.validationError,
      "Month must use YYYY-MM.",
    );
  }
  return {
    year: Number(match[1]),
    monthNumber: Number(match[2]),
  };
};

export const resolveMonthlyReportTarget = async (
  employeeId: string,
  month: string,
  timeZone: string,
): Promise<MonthlyReportTargetResult> => {
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError(400, ERROR_CODES.badRequest, "Employee ID is invalid.");
  }

  const parsed = parseReportMonth(month);
  const employee = await UserModel.findOne({
    _id: employeeId,
    role: "EMPLOYEE",
  })
    .select("_id employeeCode fullName department designation isActive")
    .lean();

  if (employee === null) {
    throw new AppError(404, ERROR_CODES.notFound, "Employee was not found.");
  }

  return {
    employee: {
      id: String(employee._id),
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      department: employee.department,
      designation: employee.designation,
      isActive: employee.isActive,
    },
    month,
    bounds: getLocalMonthBoundsForMonth(
      parsed.year,
      parsed.monthNumber,
      timeZone,
    ),
  };
};

export const getMonthlyAttendanceReport = async (
  employeeId: string,
  month: string,
  timeZone: string,
): Promise<MonthlyAttendanceReport> => {
  const target = await resolveMonthlyReportTarget(employeeId, month, timeZone);
  const sessions = await AttendanceSessionModel.find({
    employee: employeeId,
    checkInAt: {
      $gte: target.bounds.startUtc,
      $lt: target.bounds.endUtc,
    },
  })
    .sort({ checkInAt: 1, _id: 1 })
    .lean();

  const days = new Map<string, MonthlyReportDay>();
  let monthlyTotalMs = 0;

  for (const session of sessions) {
    const localDate = getLocalDateParts(session.checkInAt, timeZone);
    const date = `${String(localDate.year).padStart(4, "0")}-${String(
      localDate.month,
    ).padStart(2, "0")}-${String(localDate.day).padStart(2, "0")}`;

    const status = getAttendanceStatus(session);
    const durationMs =
      status === "COMPLETED"
        ? calculateCompletedDurationMs(session.checkInAt, session.checkOutAt)
        : null;

    const reportSession: MonthlyReportSession = {
      id: String(session._id),
      checkInAt: session.checkInAt,
      checkOutAt: session.checkOutAt,
      durationMs,
      status,
    };

    const day = days.get(date) ?? {
      date,
      sessions: [],
      completedTotalMs: 0,
    };
    day.sessions.push(reportSession);
    if (durationMs !== null) {
      day.completedTotalMs += durationMs;
      monthlyTotalMs += durationMs;
    }
    days.set(date, day);
  }

  return {
    employee: target.employee,
    month,
    timezone: timeZone,
    days: [...days.values()].sort((left, right) =>
      left.date.localeCompare(right.date),
    ),
    monthlyTotalMs,
  };
};
