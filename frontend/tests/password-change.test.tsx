// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PasswordChangePage } from "../features/auth/password-change-page";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const currentUser = (
  mustChangePassword: boolean,
  role: "ADMIN" | "EMPLOYEE" = "EMPLOYEE",
) => ({
  id: "user-1",
  fullName: "Example User",
  email: "person@example.com",
  role,
  isActive: true,
  mustChangePassword,
});

const renderPasswordChangePage = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <PasswordChangePage />
    </QueryClientProvider>,
  );
};

const fillPasswordFields = async (
  user: ReturnType<typeof userEvent.setup>,
  newPassword = "a-new-password-123",
  confirmation = newPassword,
) => {
  await user.type(
    screen.getByLabelText("Current password"),
    "old-password-123",
  );
  await user.type(screen.getByLabelText("New password"), newPassword);
  await user.type(screen.getByLabelText("Confirm new password"), confirmation);
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replace.mockReset();
});

describe("mandatory password change", () => {
  it("validates the new password and confirmation before sending a request", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: currentUser(true) }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderPasswordChangePage();
    await screen.findByRole("heading", { name: "Change your password" });

    await fillPasswordFields(user, "short", "different-password");
    await user.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByText("Use at least 12 characters.")).toBeTruthy();
    expect(screen.getByText("The new passwords do not match.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("enforces the backend bcrypt byte limit for UTF-8 passwords", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: currentUser(true) }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderPasswordChangePage();
    await screen.findByRole("heading", { name: "Change your password" });

    await fillPasswordFields(user, "é".repeat(37));
    await user.click(screen.getByRole("button", { name: "Change password" }));

    expect(
      await screen.findByText("Password must not exceed 72 UTF-8 bytes."),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("changes the password, invalidates the session, and routes the user", async () => {
    const user = userEvent.setup();
    const initialUser = currentUser(true, "ADMIN");
    const changedUser = currentUser(false, "ADMIN");
    let sessionRequests = 0;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith("/auth/me")) {
          sessionRequests += 1;
          return response({
            success: true,
            data: sessionRequests === 1 ? initialUser : changedUser,
          });
        }
        if (String(input).endsWith("/auth/change-password")) {
          expect(init?.method).toBe("POST");
          return response({ success: true, data: changedUser });
        }
        throw new Error(`Unexpected request: ${String(input)}`);
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    renderPasswordChangePage();
    await screen.findByRole("heading", { name: "Change your password" });
    await fillPasswordFields(user);
    await user.click(screen.getByRole("button", { name: "Change password" }));

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/admin/dashboard");
    });
    const changeRequest = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith("/auth/change-password"),
    );
    expect(changeRequest).toBeDefined();
    const body = JSON.parse(String(changeRequest?.[1]?.body)) as object;
    expect(body).toEqual({
      currentPassword: "old-password-123",
      newPassword: "a-new-password-123",
    });
    expect(sessionRequests).toBe(1);
  });

  it("redirects users without a session to login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response(
          {
            success: false,
            error: {
              code: "UNAUTHORIZED",
              message: "Authentication is required.",
            },
          },
          401,
        ),
      ),
    );
    renderPasswordChangePage();

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(
      screen.queryByRole("heading", { name: "Change your password" }),
    ).toBeNull();
  });

  it("redirects authenticated users who no longer need a password change", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({ success: true, data: currentUser(false, "EMPLOYEE") }),
      ),
    );
    renderPasswordChangePage();

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/employee/attendance");
    });
    expect(
      screen.queryByRole("heading", { name: "Change your password" }),
    ).toBeNull();
  });

  it("shows a current-password error without redirecting", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith("/auth/me")
          ? response({ success: true, data: currentUser(true) })
          : response(
              {
                success: false,
                error: {
                  code: "INVALID_CREDENTIALS",
                  message: "The current password is incorrect.",
                },
              },
              401,
            ),
      ),
    );
    renderPasswordChangePage();
    await screen.findByRole("heading", { name: "Change your password" });
    await fillPasswordFields(user);
    await user.click(screen.getByRole("button", { name: "Change password" }));

    expect(
      await screen.findByText("The current password is incorrect."),
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("returns to login when the session expires during password change", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith("/auth/me")
          ? response({ success: true, data: currentUser(true) })
          : response(
              {
                success: false,
                error: {
                  code: "UNAUTHORIZED",
                  message: "Authentication is required.",
                },
              },
              401,
            ),
      ),
    );
    renderPasswordChangePage();
    await screen.findByRole("heading", { name: "Change your password" });
    await fillPasswordFields(user);
    await user.click(screen.getByRole("button", { name: "Change password" }));

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
