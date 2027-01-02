"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import { getEmployeeProfile } from "./employee-api";

export const useEmployeeProfile = (employeeId: string) =>
  useQuery({
    queryKey: queryKeys.employees.detail(employeeId),
    queryFn: () => getEmployeeProfile(employeeId),
    enabled: employeeId.length > 0,
    retry: false,
  });
