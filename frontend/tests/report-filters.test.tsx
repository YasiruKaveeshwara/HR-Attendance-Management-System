// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportFilters } from "../features/reports/report-filters";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const employee = (
  id: string,
  fullName: string,
  employeeCode: string,
  isActive: boolean,
) => ({
  id,
  employeeCode,
  fullName,
  email: `${id}@example.com`,
  department: "Operations",
  designation: "Coordinator",
  role: "EMPLOYEE",
  isActive,
  mustChangePassword: false,
});

const employeeList = {
  employees: [
    employee("1", "Active Employee", "EMP-A", true),
    employee("2", "Inactive Employee", "EMP-I", false),
  ],
  pagination: {
    page: 1,
    limit: 100,
    total: 2,
    totalPages: 1,
  },
};

const renderFilters = (
  fetchMock: ReturnType<typeof vi.fn>,
  onSelectionChange = vi.fn(),
) => {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return {
    onSelectionChange,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ReportFilters onSelectionChange={onSelectionChange} />
      </QueryClientProvider>,
    ),
  };
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("admin report filters", () => {
  it("loads active and inactive employees in the selector", async () => {
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: employeeList }),
    );
    renderFilters(fetchMock);

    expect(await screen.findByText(/EMP-A/)).toBeTruthy();
    const options = screen
      .getByLabelText("Employee")
      .querySelectorAll("option");
    expect(
      Array.from(options).some((option) =>
        option.textContent?.includes("Inactive Employee (EMP-I) - Inactive"),
      ),
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("status=all"),
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("validates missing employee and month selections", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    renderFilters(
      vi.fn(async () => response({ success: true, data: employeeList })),
      onSelectionChange,
    );
    await screen.findByText(/EMP-A/);

    await user.click(screen.getByRole("button", { name: "View report" }));
    expect(await screen.findByText("Select an employee.")).toBeTruthy();
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it("returns no report request for an invalid month value", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: employeeList }),
    );
    renderFilters(fetchMock, onSelectionChange);
    await screen.findByText(/EMP-A/);

    await user.selectOptions(screen.getByLabelText("Employee"), "1");
    await user.type(screen.getByLabelText("Month"), "2027-13");
    await user.click(screen.getByRole("button", { name: "View report" }));

    expect(await screen.findByText("Select a valid month.")).toBeTruthy();
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("provides a valid employee/month selection without issuing a report request", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: employeeList }),
    );
    renderFilters(fetchMock, onSelectionChange);
    await screen.findByText(/EMP-A/);

    await user.selectOptions(screen.getByLabelText("Employee"), "2");
    await user.type(screen.getByLabelText("Month"), "2027-01");
    await user.click(screen.getByRole("button", { name: "View report" }));

    expect(onSelectionChange).toHaveBeenCalledWith({
      employeeId: "2",
      month: "2027-01",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows loading and error states for employee selection", async () => {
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
      .mockResolvedValueOnce(response({ success: true, data: employeeList }));
    renderFilters(fetchMock);

    expect(await screen.findByText("Could not load employees")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(/EMP-A/)).toBeTruthy();
  });
});
