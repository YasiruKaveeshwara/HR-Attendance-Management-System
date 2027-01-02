import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getCurrentUser,
  login,
  logout,
  type AuthenticatedUser,
} from "../lib/auth-api";
import { getSessionState, loadSession } from "../hooks/use-session";
import { queryKeys } from "../lib/query-keys";

const user: AuthenticatedUser = {
  id: "user-1",
  role: "EMPLOYEE",
  isActive: true,
  mustChangePassword: false,
  fullName: "Taylor Employee",
  email: "taylor@example.com",
};

describe("auth API methods", () => {
  it("uses the auth endpoints and sends login credentials", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: user }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: user }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { loggedOut: true } }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      login({ email: user.email, password: "example-password" }),
    ).resolves.toEqual(user);
    await expect(getCurrentUser()).resolves.toEqual(user);
    await expect(logout()).resolves.toEqual({ loggedOut: true });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      expect.stringContaining("/auth/login"),
      expect.stringContaining("/auth/me"),
      expect.stringContaining("/auth/logout"),
    ]);
    const [, loginInit] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(loginInit.body).toBe(
      JSON.stringify({ email: user.email, password: "example-password" }),
    );
  });
});

describe("session state", () => {
  it("distinguishes loading, authenticated, unauthenticated, and error states", () => {
    expect(
      getSessionState({
        data: undefined,
        error: null,
        isError: false,
        isPending: true,
      }),
    ).toEqual({ status: "loading" });

    expect(
      getSessionState({
        data: user,
        error: null,
        isError: false,
        isPending: false,
      }),
    ).toEqual({ status: "authenticated", user });

    expect(
      getSessionState({
        data: null,
        error: null,
        isError: false,
        isPending: false,
      }),
    ).toEqual({ status: "unauthenticated" });

    const error = new Error("Network unavailable");
    expect(
      getSessionState({
        data: undefined,
        error,
        isError: true,
        isPending: false,
      }),
    ).toEqual({ status: "error", error });
  });

  it("treats a 401 current-user response as unauthenticated", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "UNAUTHORIZED",
                message: "Authentication is required.",
              },
            }),
            {
              status: 401,
              headers: { "Content-Type": "application/json" },
            },
          ),
      ),
    );

    await expect(loadSession()).resolves.toBeNull();
  });

  it("keeps the session cache cleared after logout invalidation", async () => {
    const queryClient = new QueryClient();
    const sessionKey = queryKeys.auth.session();
    queryClient.setQueryData(sessionKey, user);
    queryClient.setQueryData(sessionKey, null);
    await queryClient.invalidateQueries({
      queryKey: sessionKey,
      refetchType: "none",
    });

    expect(queryClient.getQueryData(sessionKey)).toBeNull();
    expect(queryClient.getQueryState(sessionKey)?.isInvalidated).toBe(true);
    queryClient.clear();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
