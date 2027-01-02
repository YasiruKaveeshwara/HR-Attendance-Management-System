// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MonthlyReportPage } from "../features/reports/monthly-report-page";

const employeeId = "507f1f77bcf86cd799439011";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const employeeList = {
  employees: [
    {
      id: employeeId,
      employeeCode: "EMP-REPORT",
      fullName: "Report Employee",
      email: "report@example.com",
      department: "Operations",
      designation: "Coordinator",
      role: "EMPLOYEE",
      isActive: true,
      mustChangePassword: false,
    },
  ],
  pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
};

const renderPage = (fetchMock: ReturnType<typeof vi.fn>) => {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MonthlyReportPage />
    </QueryClientProvider>,
  );
};

const selectValidReport = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByText(/EMP-REPORT/);
  await user.selectOptions(screen.getByLabelText("Employee"), employeeId);
  await user.type(screen.getByLabelText("Month"), "2027-01");
  await user.click(screen.getByRole("button", { name: "View report" }));
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("monthly report API integration", () => {
  it("shows pending state while the valid report request is loading", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => {
      const url = String(_input);
      if (url.includes("/admin/employees")) {
        return response({ success: true, data: employeeList });
      }
      return new Promise<Response>(() => undefined);
    });
    const user = userEvent.setup();
    renderPage(fetchMock);

    await selectValidReport(user);

    expect(
      await screen.findByRole("status", {
        name: "Loading monthly attendance report",
      }),
    ).toBeTruthy();
  });

  it("sends valid employee/month parameters and renders report success", async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      if (String(input).includes("/admin/employees")) {
        return response({ success: true, data: employeeList });
      }
      return response({
        success: true,
        data: {
          employee: {
            id: employeeId,
            employeeCode: "EMP-REPORT",
            fullName: "Report Employee",
            department: "Operations",
            designation: "Coordinator",
            isActive: true,
          },
          month: "2027-01",
          timezone: "Asia/Colombo",
          days: [
            {
              date: "2027-01-02",
              sessions: [
                {
                  id: "session-1",
                  checkInAt: "2027-01-02T03:00:00.000Z",
                  checkOutAt: "2027-01-02T04:00:00.000Z",
                  durationMs: 3600000,
                  status: "COMPLETED",
                },
                {
                  id: "session-2",
                  checkInAt: "2027-01-02T04:30:00.000Z",
                  checkOutAt: "2027-01-03T04:30:00.000Z",
                  durationMs: 86400000,
                  status: "COMPLETED",
                },
                {
                  id: "session-3",
                  checkInAt: "2027-01-02T08:00:00.000Z",
                  checkOutAt: undefined,
                  durationMs: null,
                  status: "ACTIVE",
                },
              ],
              completedTotalMs: 90000000,
            },
          ],
          monthlyTotalMs: 90000000,
        },
      });
    });
    renderPage(fetchMock);

    await selectValidReport(user);

    expect(await screen.findByText("Report Employee")).toBeTruthy();
    expect(screen.getByLabelText("Status: Active")).toBeTruthy();
    expect(screen.getAllByText(/2027-01/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Daily completed time/i)).toBeTruthy();
    expect(screen.getAllByLabelText("Status: Completed").length).toBe(2);
    expect(screen.getByLabelText("Status: In progress")).toBeTruthy();
    expect(screen.getAllByText("In progress").length).toBeGreaterThan(0);
    expect(screen.getAllByText("25 hr").length).toBeGreaterThan(0);
    expect(screen.getByText(/Monthly completed time/i)).toBeTruthy();
    expect(
      requestedUrls.some(
        (url) =>
          url.includes("/admin/reports/attendance") &&
          url.includes(`employeeId=${employeeId}`) &&
          url.includes("month=2027-01"),
      ),
    ).toBe(true);
  });

  it("shows no-data state for a valid report month with no sessions", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/admin/employees")) {
        return response({ success: true, data: employeeList });
      }
      return response({
        success: true,
        data: {
          employee: {
            id: employeeId,
            employeeCode: "EMP-REPORT",
            fullName: "Report Employee",
            isActive: true,
          },
          month: "2027-01",
          timezone: "Asia/Colombo",
          days: [],
          monthlyTotalMs: 0,
        },
      });
    });
    renderPage(fetchMock);

    await selectValidReport(user);

    expect(await screen.findByText("No report data found")).toBeTruthy();
  });

  it("shows an error and retries the monthly report request", async () => {
    const user = userEvent.setup();
    let reportRequests = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/admin/employees")) {
        return response({ success: true, data: employeeList });
      }
      reportRequests += 1;
      if (reportRequests === 1) {
        return response(
          {
            success: false,
            error: {
              code: "INTERNAL_ERROR",
              message: "The request could not be completed.",
            },
          },
          500,
        );
      }
      return response({
        success: true,
        data: {
          employee: {
            id: employeeId,
            employeeCode: "EMP-REPORT",
            fullName: "Report Employee",
            isActive: true,
          },
          month: "2027-01",
          timezone: "Asia/Colombo",
          days: [],
          monthlyTotalMs: 0,
        },
      });
    });
    renderPage(fetchMock);

    await selectValidReport(user);
    expect(
      await screen.findByText("Could not load monthly report"),
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No report data found")).toBeTruthy();
  });

  it("never requests a report for invalid employee/month selections", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      void input;
      return response({ success: true, data: employeeList });
    });
    renderPage(fetchMock);
    await screen.findByText(/EMP-REPORT/);

    await user.click(screen.getByRole("button", { name: "View report" }));

    expect(await screen.findByText("Select an employee.")).toBeTruthy();
    expect(
      fetchMock.mock.calls.some((call) =>
        String(call[0]).includes("/admin/reports/attendance"),
      ),
    ).toBe(false);
  });
});
