"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import {
  createEmployee,
  listEmployees,
  type CreateEmployeeInput,
  type EmployeeListFilters,
} from "./employee-api";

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

export const useCreateEmployee = () => {
  const queryClient = useQueryClient();

  return useMutation({
    gcTime: 0,
    mutationFn: (input: CreateEmployeeInput) => createEmployee(input),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.employees.lists(),
      }),
  });
};
