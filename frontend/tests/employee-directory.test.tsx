// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmployeeDirectory } from "../features/employees/employee-directory";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const employee = (id: string, fullName: string, isActive = true) => ({
  id,
  employeeCode: `EMP-${id}`,
  fullName,
  email: `${id}@example.com`,
  department: "Operations",
  designation: "Coordinator",
  role: "EMPLOYEE",
  isActive,
  mustChangePassword: false,
});

const employeeList = (
  employees: ReturnType<typeof employee>[],
  page = 1,
  total = employees.length,
) => ({
  success: true,
  data: {
    employees,
    pagination: {
      page,
      limit: 20,
      total,
      totalPages: Math.ceil(total / 20),
    },
  },
});

const renderDirectory = (fetchMock: ReturnType<typeof vi.fn>) => {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <EmployeeDirectory />
    </QueryClientProvider>,
  );
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("admin employee directory", () => {
  it("shows loading state while the list request is pending", () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    renderDirectory(fetchMock);

    expect(
      screen.getByRole("status", { name: "Loading employees" }),
    ).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("renders real employees and pagination from the API", async () => {
    renderDirectory(
      vi.fn(async () =>
        response(
          employeeList(
            [
              employee("1", "Alex Employee"),
              employee("2", "Jamie Employee", false),
            ],
            1,
            21,
          ),
        ),
      ),
    );

    expect(await screen.findByText("Alex Employee")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Alex Employee" }).getAttribute("href"),
    ).toBe("/admin/employees/1");
    expect(screen.getByText("2@example.com")).toBeTruthy();
    expect(screen.getByLabelText("Status: Active")).toBeTruthy();
    expect(screen.getByLabelText("Status: Inactive")).toBeTruthy();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next page" })).toBeTruthy();
  });

  it("uses search and status filters in the paginated API query", async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];
    renderDirectory(
      vi.fn(async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        return response(employeeList([employee("1", "Alex Employee")]));
      }),
    );

    const search = await screen.findByRole("searchbox", {
      name: "Search employees",
    });
    await user.type(search, "Alex");
    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes("search=Alex"))).toBe(
        true,
      );
    });
    await user.selectOptions(
      screen.getByLabelText("Employment status"),
      "inactive",
    );

    await waitFor(() => {
      expect(
        requestedUrls.some(
          (url) =>
            url.includes("search=Alex") &&
            url.includes("status=inactive") &&
            url.includes("page=1") &&
            url.includes("limit=20"),
        ),
      ).toBe(true);
    });
  });

  it("shows an empty state when no employees match", async () => {
    renderDirectory(vi.fn(async () => response(employeeList([], 1, 0))));

    expect(await screen.findByText("No employees found")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows an error and retries the failed request", async () => {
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
      .mockResolvedValueOnce(
        response(employeeList([employee("1", "Alex Employee")])),
      );
    renderDirectory(fetchMock);

    expect(await screen.findByText("Could not load employees")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Alex Employee")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("loads the next result page", async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];
    renderDirectory(
      vi.fn(async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        return response(
          employeeList(
            [employee(String(requestedUrls.length), "Employee")],
            requestedUrls.length,
            21,
          ),
        );
      }),
    );
    await screen.findByText("Page 1 of 2");
    await user.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes("page=2"))).toBe(true);
    });
    expect(await screen.findByText("Page 2 of 2")).toBeTruthy();
  });
});
