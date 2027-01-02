// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import LoginPage from "../app/(auth)/login/page";
import { LoginForm } from "../features/auth/login-form";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const unauthorizedResponse = () =>
  response(
    {
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication is required.",
      },
    },
    401,
  );

const renderLoginForm = () => {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LoginForm />
    </QueryClientProvider>,
  );
};

const renderLoginPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LoginPage />
    </QueryClientProvider>,
  );
};

const fillCredentials = async (
  user: ReturnType<typeof userEvent.setup>,
  email = "person@example.com",
) => {
  await user.type(screen.getByLabelText("Work email"), email);
  await user.type(screen.getByLabelText("Password"), "correct-password");
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replace.mockReset();
});

describe("login form", () => {
  it("shows field validation errors without sending a request", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderLoginForm();

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Enter your email address.")).toBeTruthy();
    expect(screen.getByText("Enter your password.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows email format validation", async () => {
    const user = userEvent.setup();
    renderLoginForm();
    await fillCredentials(user, "not-an-email");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeTruthy();
  });

  it("shows a safe server error when credentials are rejected", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response(
          {
            success: false,
            error: {
              code: "INVALID_CREDENTIALS",
              message: "Email or password is incorrect.",
            },
          },
          401,
        ),
      ),
    );
    renderLoginForm();
    await fillCredentials(user);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("Email or password is incorrect."),
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    ["admin", "ADMIN", false, "/admin/dashboard"],
    ["employee", "EMPLOYEE", false, "/employee/attendance"],
    ["temporary-password user", "EMPLOYEE", true, "/change-password"],
  ] as const)(
    "routes a successful %s login to the appropriate page",
    async (_description, role, mustChangePassword, expectedPath) => {
      const user = userEvent.setup();
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) =>
          String(input).endsWith("/auth/me")
            ? unauthorizedResponse()
            : response({
                success: true,
                data: {
                  id: "user-1",
                  fullName: "Example User",
                  email: "person@example.com",
                  role,
                  isActive: true,
                  mustChangePassword,
                },
              }),
        ),
      );
      renderLoginPage();
      await screen.findByRole("button", { name: "Sign in" });
      await fillCredentials(user);
      await user.click(screen.getByRole("button", { name: "Sign in" }));

      await waitFor(() => {
        expect(replace).toHaveBeenCalledWith(expectedPath);
      });
      expect(replace).toHaveBeenCalledTimes(1);
    },
  );

  it("disables the submit button while login is pending", async () => {
    const user = userEvent.setup();
    let resolveResponse: (value: Response) => void = () => undefined;
    const pendingResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) =>
        String(input).endsWith("/auth/me")
          ? Promise.resolve(unauthorizedResponse())
          : pendingResponse,
      ),
    );
    renderLoginPage();
    await screen.findByRole("button", { name: "Sign in" });
    await fillCredentials(user);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const pendingButton = await screen.findByRole("button", {
      name: "Signing in...",
    });
    expect(pendingButton.hasAttribute("disabled")).toBe(true);

    resolveResponse(
      response({
        success: true,
        data: {
          id: "user-1",
          fullName: "Example User",
          email: "person@example.com",
          role: "EMPLOYEE",
          isActive: true,
          mustChangePassword: false,
        },
      }),
    );
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/employee/attendance");
    });
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("redirects an existing temporary-password session to password change", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({
          success: true,
          data: {
            id: "user-1",
            fullName: "Example User",
            email: "person@example.com",
            role: "EMPLOYEE",
            isActive: true,
            mustChangePassword: true,
          },
        }),
      ),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <LoginPage />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/change-password");
    });
    expect(
      screen.queryByRole("heading", { name: "Sign in to your account" }),
    ).toBeNull();
  });
});
