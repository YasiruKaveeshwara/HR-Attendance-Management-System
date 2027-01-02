"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import {
  getAttendanceHistory,
  type AttendanceHistoryFilters,
} from "./attendance-api";

export const useAttendanceHistory = (filters: AttendanceHistoryFilters) =>
  useQuery({
    queryKey: queryKeys.attendance.history({
      page: filters.page,
      limit: filters.limit,
      from: filters.from || undefined,
      to: filters.to || undefined,
    }),
    queryFn: () => getAttendanceHistory(filters),
    retry: false,
  });
