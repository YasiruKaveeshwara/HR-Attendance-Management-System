// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmployeeEditPage } from "../features/employees/employee-edit-page";
import { queryKeys } from "../lib/query-keys";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const employee = {
  id: "employee-1",
  employeeCode: "EMP-ABC123",
  fullName: "Casey Employee",
  email: "casey@example.com",
  phone: "+1 555-0100",
  department: "Operations",
  designation: "Coordinator",
  role: "EMPLOYEE",
  isActive: true,
};

const renderEditPage = (
  fetchMock: ReturnType<typeof vi.fn>,
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  }),
) => {
  vi.stubGlobal("fetch", fetchMock);
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <EmployeeEditPage employeeId={employee.id} />
      </QueryClientProvider>,
    ),
  };
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("admin employee edit form", () => {
  it("loads and prepopulates profile data without making security fields editable", async () => {
    renderEditPage(
      vi.fn(async () =>
        response({
          success: true,
          data: {
            ...employee,
            mustChangePassword: true,
            passwordHash: "must-not-be-shown",
          },
        }),
      ),
    );

    expect(await screen.findByDisplayValue("Casey Employee")).toBeTruthy();
    expect(screen.getByDisplayValue("casey@example.com")).toBeTruthy();
    expect(screen.getByDisplayValue("+1 555-0100")).toBeTruthy();
    expect(screen.getByText("EMP-ABC123")).toBeTruthy();
    expect(screen.queryByText("must-not-be-shown")).toBeNull();
    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(screen.getByRole("link", { name: "Cancel" }).getAttribute("href")).toBe(
      "/admin/employees/employee-1",
    );
  });

  it("submits only changed editable fields and invalidates list and detail queries", async () => {
    const user = userEvent.setup();
    let updatedEmployee = employee;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        updatedEmployee = { ...employee, fullName: "Casey Updated" };
        return response({
          success: true,
          data: updatedEmployee,
        });
      }
      return response({ success: true, data: updatedEmployee });
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const listKey = queryKeys.employees.list({
      search: undefined,
      status: "all",
      page: 1,
      limit: 20,
    });
    const detailKey = queryKeys.employees.detail(employee.id);
    queryClient.setQueryData(listKey, { employees: [employee], pagination: {} });
    const { queryClient: mountedClient } = renderEditPage(
      fetchMock,
      queryClient,
    );
    const fullName = await screen.findByLabelText("Full name");
    await user.clear(fullName);
    await user.type(fullName, "Casey Updated");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Employee details updated")).toBeTruthy();
    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(patchCall).toBeTruthy();
    const [, patchInit] = patchCall as [RequestInfo | URL, RequestInit];
    expect(JSON.parse(String(patchInit.body))).toEqual({
      fullName: "Casey Updated",
    });
    expect(mountedClient.getQueryState(listKey)?.isInvalidated).toBe(true);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(mountedClient.getQueryData(detailKey)).toMatchObject({
      fullName: "Casey Updated",
    });
  });

  it("shows a server conflict and preserves the form values", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "PATCH"
        ? response(
            {
              success: false,
              error: {
                code: "CONFLICT",
                message: "An account with this email already exists.",
              },
            },
            409,
          )
        : response({ success: true, data: employee }),
    );
    renderEditPage(fetchMock);

    const email = await screen.findByLabelText("Work email");
    await user.clear(email);
    await user.type(email, "existing@example.com");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("An account with this email already exists."),
    ).toBeTruthy();
    expect(screen.getByDisplayValue("existing@example.com")).toBeTruthy();
  });

  it("resets unsaved changes and refuses to clear an existing phone number", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: employee }),
    );
    renderEditPage(fetchMock);

    const department = await screen.findByLabelText("Department");
    await user.clear(department);
    await user.type(department, "People");
    await user.click(screen.getByRole("button", { name: "Reset changes" }));
    expect(
      (screen.getByLabelText("Department") as HTMLInputElement).value,
    ).toBe("Operations");

    const phone = screen.getByLabelText("Phone number (optional)");
    await user.clear(phone);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText(
        "Enter a replacement phone number; an existing number cannot be cleared.",
      ),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
