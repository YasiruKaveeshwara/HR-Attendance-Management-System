// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmployeeProfilePage } from "../features/employees/employee-profile-page";
import { queryKeys } from "../lib/query-keys";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const employee = (isActive = true) => ({
  id: "employee-1",
  employeeCode: "EMP-ABC123",
  fullName: "Casey Employee",
  email: "casey@example.com",
  phone: "+1 555-0100",
  department: "Operations",
  designation: "Coordinator",
  role: "EMPLOYEE",
  isActive,
});

const renderProfile = (fetchMock: ReturnType<typeof vi.fn>) => {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <EmployeeProfilePage employeeId="employee-1" />
      </QueryClientProvider>,
    ),
  };
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("employee deactivation", () => {
  it("explains the impact and cancels without sending a request", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: employee() }),
    );
    renderProfile(fetchMock);

    await screen.findByText("Casey Employee");
    await user.click(
      screen.getByRole("button", { name: "Deactivate employee" }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Casey Employee")).toBeTruthy();
    expect(
      within(dialog).getByText(/attendance history will be retained/i),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows a clear active-session conflict and keeps the account active", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "PATCH"
        ? response(
            {
              success: false,
              error: {
                code: "CONFLICT",
                message: "The employee must check out before deactivation.",
              },
            },
            409,
          )
        : response({ success: true, data: employee() }),
    );
    renderProfile(fetchMock);

    await screen.findByText("Casey Employee");
    await user.click(
      screen.getByRole("button", { name: "Deactivate employee" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Confirm deactivation" }),
    );

    expect(
      await screen.findByText(
        "This employee has an active attendance session. They must check out before the account can be deactivated.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText("Status: Active")).toBeTruthy();
  });

  it("soft-deactivates, retains history messaging, and refreshes profile and lists", async () => {
    const user = userEvent.setup();
    let active = true;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        active = false;
        return response({ success: true, data: employee(false) });
      }
      return response({ success: true, data: employee(active) });
    });
    const { queryClient } = renderProfile(fetchMock);
    const listKey = queryKeys.employees.list({
      search: undefined,
      status: "all",
      page: 1,
      limit: 20,
    });
    queryClient.setQueryData(listKey, {
      employees: [employee()],
      pagination: {},
    });

    await screen.findByText("Casey Employee");
    await user.click(
      screen.getByRole("button", { name: "Deactivate employee" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Confirm deactivation" }),
    );

    expect(await screen.findByLabelText("Status: Inactive")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Deactivate employee" }),
    ).toBeNull();
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(
      false,
    );
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).endsWith("/admin/employees/employee-1/deactivate") &&
          init?.method === "PATCH",
      ),
    ).toBe(true);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(queryClient.getQueryData(queryKeys.employees.detail("employee-1"))).toMatchObject({
      isActive: false,
    });
  });
});
