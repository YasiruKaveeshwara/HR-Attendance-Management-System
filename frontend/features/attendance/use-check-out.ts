"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";
import { checkOut } from "./attendance-api";

export const useCheckOut = () => {
  const queryClient = useQueryClient();
  const refreshAttendance = () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.attendance.all,
    });

  return useMutation({
    mutationFn: checkOut,
    onSuccess: refreshAttendance,
    onError: (error) =>
      error instanceof ApiError && error.status === 409
        ? refreshAttendance()
        : undefined,
  });
};
