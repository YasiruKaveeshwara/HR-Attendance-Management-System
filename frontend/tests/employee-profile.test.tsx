// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmployeeProfilePage } from "../features/employees/employee-profile-page";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const profile = (isActive = true) => ({
  id: "employee-1",
  employeeCode: "EMP-ABC123",
  fullName: "Casey Employee",
  email: "casey@example.com",
  phone: "+1 555-0100",
  department: "Operations",
  designation: "Coordinator",
  role: "EMPLOYEE",
  isActive,
  mustChangePassword: true,
  passwordHash: "must-not-be-shown",
  temporaryPassword: "must-not-be-shown",
});

const renderProfile = (fetchMock: ReturnType<typeof vi.fn>) => {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <EmployeeProfilePage employeeId="employee-1" />
    </QueryClientProvider>,
  );
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("admin employee profile", () => {
  it("shows a loading state while the profile is being fetched", () => {
    renderProfile(vi.fn(() => new Promise<Response>(() => undefined)));

    expect(
      screen.getByRole("status", { name: "Loading employee profile" }),
    ).toBeTruthy();
  });

  it.each([
    ["active", true],
    ["inactive", false],
  ] as const)(
    "shows required fields and %s status",
    async (_label, isActive) => {
      const fetchMock = vi.fn(async () =>
        response({ success: true, data: profile(isActive) }),
      );
      renderProfile(fetchMock);

      expect(await screen.findByText("Casey Employee")).toBeTruthy();
      expect(screen.getByText("EMP-ABC123")).toBeTruthy();
      expect(screen.getByText("casey@example.com")).toBeTruthy();
      expect(screen.getByText("+1 555-0100")).toBeTruthy();
      expect(screen.getByText("Operations")).toBeTruthy();
      expect(screen.getByText("Coordinator")).toBeTruthy();
      expect(
        screen.getByRole("link", { name: "Edit employee" }).getAttribute("href"),
      ).toBe("/admin/employees/employee-1/edit");
      if (isActive) {
        expect(
          screen.getByRole("button", { name: "Deactivate employee" }),
        ).toBeTruthy();
      } else {
        expect(
          screen.queryByRole("button", { name: "Deactivate employee" }),
        ).toBeNull();
      }
      expect(
        screen.getByLabelText(`Status: ${isActive ? "Active" : "Inactive"}`),
      ).toBeTruthy();
      expect(screen.queryByText("must-not-be-shown")).toBeNull();
      expect(screen.queryByText("mustChangePassword")).toBeNull();
      expect(fetchMock).toHaveBeenCalledWith(
        "http://localhost:5000/api/v1/admin/employees/employee-1",
        expect.objectContaining({ method: "GET" }),
      );
    },
  );

  it("shows not-found state for a missing profile without retrying", async () => {
    const fetchMock = vi.fn(async () =>
      response(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: "Employee was not found.",
          },
        },
        404,
      ),
    );
    renderProfile(fetchMock);

    expect(await screen.findByText("Employee not found")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("link", { name: "Return to employees" }),
    ).toBeTruthy();
  });

  it("shows a recoverable error state and retries a failed request", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response(
          {
            success: false,
            error: {
              code: "INTERNAL_ERROR",
              message: "The request could not be completed.",
            },
          },
          500,
        ),
      )
      .mockResolvedValueOnce(response({ success: true, data: profile(false) }));
    renderProfile(fetchMock);

    expect(
      await screen.findByText("Could not load employee profile"),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Casey Employee")).toBeTruthy();
    expect(screen.getByLabelText("Status: Inactive")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("labels missing optional details instead of leaving them blank", async () => {
    renderProfile(
      vi.fn(async () =>
        response({
          success: true,
          data: {
            ...profile(),
            phone: undefined,
            department: undefined,
            designation: undefined,
          },
        }),
      ),
    );

    expect(await screen.findByText("Casey Employee")).toBeTruthy();
    expect(screen.getAllByText("Not provided")).toHaveLength(3);
  });
});
