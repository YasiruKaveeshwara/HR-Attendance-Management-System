import { apiRequest } from "../../lib/api";

export interface TodayAttendanceSession {
  id: string;
  employeeId: string;
  checkInAt: string;
  checkOutAt?: string;
  durationMs: number;
  status: "ACTIVE" | "COMPLETED";
}

export interface TodayAttendanceSummary {
  date: string;
  activeSession: TodayAttendanceSession | null;
  completedSessions: TodayAttendanceSession[];
  completedTotalMs: number;
}

export interface CheckInResult {
  id: string;
  employeeId: string;
  checkInAt: string;
  status: "ACTIVE";
}

export interface CheckOutResult {
  id: string;
  employeeId: string;
  checkInAt: string;
  checkOutAt: string;
  durationMs: number;
  status: "COMPLETED";
}

export interface AttendanceHistoryFilters {
  page: number;
  limit: number;
  from?: string;
  to?: string;
}

export interface AttendanceHistoryItem {
  id: string;
  employeeId: string;
  checkInAt: string;
  checkOutAt?: string;
  durationMs: number;
  status: "ACTIVE" | "COMPLETED";
}

export interface AttendanceHistoryResult {
  sessions: AttendanceHistoryItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const getTodayAttendance = (): Promise<TodayAttendanceSummary> =>
  apiRequest("/attendance/me/today");

export const checkIn = (): Promise<CheckInResult> =>
  apiRequest("/attendance/check-in", {
    method: "POST",
    body: JSON.stringify({}),
  });

export const checkOut = (): Promise<CheckOutResult> =>
  apiRequest("/attendance/check-out", {
    method: "POST",
    body: JSON.stringify({}),
  });

export const getAttendanceHistory = (
  filters: AttendanceHistoryFilters,
): Promise<AttendanceHistoryResult> => {
  const searchParams = new URLSearchParams({
    page: String(filters.page),
    limit: String(filters.limit),
  });
  if (filters.from) searchParams.set("from", filters.from);
  if (filters.to) searchParams.set("to", filters.to);

  return apiRequest(`/attendance/me/history?${searchParams.toString()}`);
};
