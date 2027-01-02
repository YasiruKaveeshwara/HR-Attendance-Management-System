import { apiRequest } from "../../lib/api";

export interface MonthlyReportEmployee {
  id: string;
  employeeCode?: string;
  fullName: string;
  department?: string;
  designation?: string;
  isActive: boolean;
}

export interface MonthlyReportSession {
  id: string;
  checkInAt: string;
  checkOutAt?: string;
  durationMs: number | null;
  status: "ACTIVE" | "COMPLETED";
}

export interface MonthlyReportDay {
  date: string;
  sessions: MonthlyReportSession[];
  completedTotalMs: number;
}

export interface MonthlyAttendanceReport {
  employee: MonthlyReportEmployee;
  month: string;
  timezone: string;
  days: MonthlyReportDay[];
  monthlyTotalMs: number;
}

export const getMonthlyAttendanceReport = (
  employeeId: string,
  month: string,
): Promise<MonthlyAttendanceReport> => {
  const searchParams = new URLSearchParams({
    employeeId,
    month,
  });

  return apiRequest(`/admin/reports/attendance?${searchParams.toString()}`);
};
