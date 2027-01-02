"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import { getTodayAttendance } from "./attendance-api";

export const useTodayAttendance = () =>
  useQuery({
    queryKey: queryKeys.attendance.today(),
    queryFn: getTodayAttendance,
    retry: false,
  });
