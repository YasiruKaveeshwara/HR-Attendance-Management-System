import mongoose from "mongoose";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { UserModel } from "../models/user.js";
import type { LocalTimeBounds } from "../utils/attendance.js";
import { getLocalMonthBoundsForMonth } from "../utils/attendance.js";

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
