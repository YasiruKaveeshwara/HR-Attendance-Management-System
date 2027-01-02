"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import { getMonthlyAttendanceReport } from "./report-api";

export interface MonthlyReportSelection {
  employeeId: string;
  month: string;
}

const isValidSelection = (
  selection: MonthlyReportSelection | null,
): selection is MonthlyReportSelection =>
  selection !== null &&
  /^[a-fA-F0-9]{24}$/.test(selection.employeeId) &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(selection.month);

export const useMonthlyReport = (selection: MonthlyReportSelection | null) =>
  useQuery({
    queryKey: selection
      ? queryKeys.reports.monthly(selection.employeeId, selection.month)
      : (["reports", "monthly", "none"] as const),
    queryFn: () =>
      selection
        ? getMonthlyAttendanceReport(selection.employeeId, selection.month)
        : Promise.reject(new Error("A valid report selection is required.")),
    enabled: isValidSelection(selection),
    retry: false,
  });
