// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoleGuard } from "../features/auth/role-guard";

const { replace, pathname } = vi.hoisted(() => ({
  replace: vi.fn(),
  pathname: "/admin/dashboard",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => pathname,
}));

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const userData = (role: "ADMIN" | "EMPLOYEE", mustChangePassword = false) => ({
  id: "user-1",
  fullName: "Taylor Example",
  email: "taylor@example.com",
  role,
  isActive: true,
  mustChangePassword,
});

const unauthorized = () =>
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

const renderGuard = (
  role: "ADMIN" | "EMPLOYEE",
  fetchMock: ReturnType<typeof vi.fn>,
) => {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RoleGuard role={role}>
        <p>Protected content</p>
      </RoleGuard>
    </QueryClientProvider>,
  );
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replace.mockReset();
});

describe("role application shell", () => {
  it("shows loading state until the session resolves", async () => {
    let resolveResponse: (value: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    renderGuard(
      "ADMIN",
      vi.fn(() => pending),
    );

    expect(
      screen.getByRole("status", { name: "Checking your account" }),
    ).toBeTruthy();
    expect(screen.queryByText("Protected content")).toBeNull();

    resolveResponse(response({ success: true, data: userData("ADMIN") }));
    expect(await screen.findByText("Protected content")).toBeTruthy();
  });

  it("redirects users who must change their password before showing app navigation", async () => {
    renderGuard(
      "ADMIN",
      vi.fn(async () =>
        response({
          success: true,
          data: userData("ADMIN", true),
        }),
      ),
    );

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/change-password");
    });
    expect(screen.queryByText("Protected content")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("redirects users with the wrong role to their own application area", async () => {
    renderGuard(
      "ADMIN",
      vi.fn(async () =>
        response({ success: true, data: userData("EMPLOYEE") }),
      ),
    );

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/employee/attendance");
    });
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("redirects unauthenticated users to login", async () => {
    renderGuard(
      "ADMIN",
      vi.fn(async () => unauthorized()),
    );

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("shows role-specific navigation and toggles it on mobile", async () => {
    const user = userEvent.setup();
    renderGuard(
      "ADMIN",
      vi.fn(async () => response({ success: true, data: userData("ADMIN") })),
    );
    const nav = await screen.findByRole("navigation", {
      name: "Administrator navigation",
    });
    expect(screen.getByRole("link", { name: "Employees" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Reports" })).toBeTruthy();

    const mobileToggle = screen.getByRole("button", {
      name: "Open navigation",
    });
    expect(nav.closest("aside")?.className).toContain("hidden");
    await user.click(mobileToggle);
    expect(mobileToggle.getAttribute("aria-expanded")).toBe("true");
    expect(nav.closest("aside")?.className).not.toContain("hidden");
  });

  it("shows profile details and logs out through the profile menu", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith("/auth/me")
        ? response({ success: true, data: userData("ADMIN") })
        : response({ success: true, data: { loggedOut: true } }),
    );
    renderGuard("ADMIN", fetchMock);

    await user.click(
      await screen.findByRole("button", {
        name: "Account menu for Taylor Example",
      }),
    );
    expect(await screen.findByText("taylor@example.com")).toBeTruthy();
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(
      fetchMock.mock.calls.some(([input]) =>
        String(input).endsWith("/auth/logout"),
      ),
    ).toBe(true);
  });

  it("uses simplified employee navigation", async () => {
    renderGuard(
      "EMPLOYEE",
      vi.fn(async () =>
        response({ success: true, data: userData("EMPLOYEE") }),
      ),
    );

    await screen.findByRole("navigation", {
      name: "Employee navigation",
    });
    expect(screen.getByRole("link", { name: "Attendance" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Attendance history" }),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Employees" })).toBeNull();
  });
});
