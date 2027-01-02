"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import { listEmployees, type EmployeeListFilters } from "./employee-api";

export const useEmployeeList = (filters: EmployeeListFilters) =>
  useQuery({
    queryKey: queryKeys.employees.list({
      search: filters.search || undefined,
      status: filters.status,
      page: filters.page,
      limit: filters.limit,
    }),
    queryFn: () => listEmployees(filters),
  });
