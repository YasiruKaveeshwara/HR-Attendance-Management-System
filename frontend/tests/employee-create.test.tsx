// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmployeeCreateForm } from "../features/employees/employee-create-form";
import { queryKeys } from "../lib/query-keys";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const createdEmployee = {
  id: "employee-1",
  employeeCode: "EMP-ABC123",
  fullName: "Casey Employee",
  email: "casey@example.com",
  department: "Operations",
  designation: "Coordinator",
  role: "EMPLOYEE",
  isActive: true,
  mustChangePassword: true,
  temporaryPassword: "one-time-secret",
};
const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard",
);

const renderCreateForm = (
  fetchMock: ReturnType<typeof vi.fn>,
  queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  }),
) => {
  vi.stubGlobal("fetch", fetchMock);
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <EmployeeCreateForm />
      </QueryClientProvider>,
    ),
  };
};

const fillRequiredFields = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText("Full name"), "Casey Employee");
  await user.type(screen.getByLabelText("Work email"), "casey@example.com");
  await user.type(screen.getByLabelText("Department"), "Operations");
  await user.type(screen.getByLabelText("Designation"), "Coordinator");
};

afterEach(() => {
  cleanup();
  if (originalClipboardDescriptor) {
    Object.defineProperty(navigator, "clipboard", originalClipboardDescriptor);
  } else {
    Reflect.deleteProperty(navigator, "clipboard");
  }
  vi.unstubAllGlobals();
});

describe("employee creation form", () => {
  it("validates required fields before making a request", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    renderCreateForm(fetchMock);

    await user.click(screen.getByRole("button", { name: "Create employee" }));

    expect(
      await screen.findByText("Enter the employee's full name."),
    ).toBeTruthy();
    expect(screen.getByText("Enter a valid work email address.")).toBeTruthy();
    expect(screen.getByText("Enter a department.")).toBeTruthy();
    expect(screen.getByText("Enter a designation.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a server validation error without reporting success", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      response(
        {
          success: false,
          error: {
            code: "CONFLICT",
            message: "An account with this email already exists.",
          },
        },
        409,
      ),
    );
    renderCreateForm(fetchMock);
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Create employee" }));

    expect(
      await screen.findByText("An account with this email already exists."),
    ).toBeTruthy();
    expect(screen.queryByText("Employee account created")).toBeNull();
  });

  it("sends a typed payload, shows one-time credentials, and invalidates employee lists", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: createdEmployee }, 201),
    );
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const listKey = queryKeys.employees.list({
      search: undefined,
      status: "all",
      page: 1,
      limit: 20,
    });
    queryClient.setQueryData(listKey, { employees: [], pagination: {} });
    renderCreateForm(fetchMock, queryClient);
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Create employee" }));

    expect(await screen.findByText("one-time-secret")).toBeTruthy();
    expect(screen.getByText("EMP-ABC123")).toBeTruthy();
    expect(screen.getByText("casey@example.com")).toBeTruthy();
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
    await waitFor(() =>
      expect(queryClient.getMutationCache().getAll()).toHaveLength(0),
    );

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      fullName: "Casey Employee",
      email: "casey@example.com",
      department: "Operations",
      designation: "Coordinator",
    });
  });

  it("sends a supplied optional phone number", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: createdEmployee }, 201),
    );
    renderCreateForm(fetchMock);
    await fillRequiredFields(user);
    await user.type(
      screen.getByLabelText("Phone number (optional)"),
      "+1 555-0100",
    );
    await user.click(screen.getByRole("button", { name: "Create employee" }));

    await screen.findByText("one-time-secret");
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body))).toMatchObject({
      phone: "+1 555-0100",
    });
  });

  it("disables submission while the create request is pending", async () => {
    const user = userEvent.setup();
    let resolveResponse: (value: Response) => void = () => undefined;
    const pendingResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    renderCreateForm(vi.fn(() => pendingResponse));
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Create employee" }));

    const pendingButton = await screen.findByRole("button", {
      name: "Creating employee...",
    });
    expect(pendingButton.hasAttribute("disabled")).toBe(true);

    resolveResponse(response({ success: true, data: createdEmployee }, 201));
    expect(await screen.findByText("one-time-secret")).toBeTruthy();
  });

  it("copies credentials and clears them when the dialog is closed", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: createdEmployee }, 201),
    );
    renderCreateForm(fetchMock);
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Create employee" }));
    await screen.findByRole("dialog");

    await user.click(screen.getByRole("button", { name: "Copy credentials" }));

    expect(writeText).toHaveBeenCalledWith(
      "Employee ID: EMP-ABC123\nEmail: casey@example.com\nTemporary password: one-time-secret",
    );
    expect(
      await screen.findByText("Credentials copied to clipboard."),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close credentials" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("one-time-secret")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("explains when clipboard copying is unavailable", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error("Clipboard denied")),
      },
    });
    renderCreateForm(
      vi.fn(async () =>
        response({ success: true, data: createdEmployee }, 201),
      ),
    );
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Create employee" }));
    await screen.findByRole("dialog");

    await user.click(screen.getByRole("button", { name: "Copy credentials" }));

    expect(
      await screen.findByText(
        "Could not copy credentials. You can select and copy them manually.",
      ),
    ).toBeTruthy();
  });

  it("supports Escape to close and clear one-time credentials", async () => {
    const user = userEvent.setup();
    renderCreateForm(
      vi.fn(async () =>
        response({ success: true, data: createdEmployee }, 201),
      ),
    );
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Create employee" }));
    await screen.findByRole("dialog");

    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("one-time-secret")).toBeNull();
  });
});
