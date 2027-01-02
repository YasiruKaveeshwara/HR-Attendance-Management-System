"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import { deactivateEmployee } from "./employee-api";

export const useDeactivateEmployee = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (employeeId: string) => deactivateEmployee(employeeId),
    onSuccess: async (employee) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.employees.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.employees.detail(employee.id),
        }),
      ]);
    },
  });
};
