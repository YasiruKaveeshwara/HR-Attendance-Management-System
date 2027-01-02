"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../../lib/query-keys";
import { updateEmployee, type UpdateEmployeeInput } from "./employee-api";

interface UpdateEmployeeVariables {
  employeeId: string;
  input: UpdateEmployeeInput;
}

export const useUpdateEmployee = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ employeeId, input }: UpdateEmployeeVariables) =>
      updateEmployee(employeeId, input),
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
