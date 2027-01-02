"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { ApiError } from "../lib/api";
import {
  getCurrentUser,
  changePassword,
  login,
  logout,
  type AuthenticatedUser,
  type LoginInput,
  type PasswordChangeInput,
} from "../lib/auth-api";
import { queryKeys } from "../lib/query-keys";

export type SessionState =
  | { status: "loading" }
  | { status: "authenticated"; user: AuthenticatedUser }
  | { status: "unauthenticated" }
  | { status: "error"; error: unknown; retry?: () => void };

export const getSessionState = (
  query: Pick<
    UseQueryResult<AuthenticatedUser | null, Error>,
    "data" | "error" | "isError" | "isPending"
  >,
): SessionState => {
  if (query.isPending) {
    return { status: "loading" };
  }
  if (query.isError) {
    return { status: "error", error: query.error };
  }
  if (query.data === null) {
    return { status: "unauthenticated" };
  }
  if (query.data !== undefined) {
    return { status: "authenticated", user: query.data };
  }
  return {
    status: "error",
    error: new Error("The session query completed without a result."),
  };
};

export const loadSession = async (): Promise<AuthenticatedUser | null> => {
  try {
    return await getCurrentUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
};

export const useSession = (): SessionState => {
  const query = useQuery<AuthenticatedUser | null, Error>({
    queryKey: queryKeys.auth.session(),
    queryFn: loadSession,
  });

  const state = getSessionState(query);
  return state.status === "error"
    ? { ...state, retry: () => void query.refetch() }
    : state;
};

export const useLogin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: LoginInput) => login(input),
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.auth.session(), user);
    },
  });
};

export const useLogout = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      const sessionKey = queryKeys.auth.session();
      queryClient.setQueryData<AuthenticatedUser | null>(sessionKey, null);
      return queryClient.invalidateQueries({
        queryKey: sessionKey,
        refetchType: "none",
      });
    },
  });
};

export const useChangePassword = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: PasswordChangeInput) => changePassword(input),
    onSuccess: async (user) => {
      const sessionKey = queryKeys.auth.session();
      queryClient.setQueryData(sessionKey, user);
      await queryClient.invalidateQueries({
        queryKey: sessionKey,
        refetchType: "none",
      });
    },
  });
};
