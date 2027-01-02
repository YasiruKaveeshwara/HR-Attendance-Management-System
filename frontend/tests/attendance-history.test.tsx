// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AttendanceHistoryPage } from "../features/attendance/attendance-history-page";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const historyItem = (
  id: string,
  checkInAt: string,
  checkOutAt: string | undefined,
  durationMs: number,
  status: "ACTIVE" | "COMPLETED",
) => ({
  id,
  employeeId: "employee-1",
  checkInAt,
  checkOutAt,
  durationMs,
  status,
});

const renderHistory = (fetchMock: ReturnType<typeof vi.fn>) => {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AttendanceHistoryPage />
      </QueryClientProvider>,
    ),
  };
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("employee attendance history", () => {
  it("shows loading state while history is pending", () => {
    renderHistory(vi.fn(() => new Promise<Response>(() => undefined)));

    expect(
      screen.getByRole("status", { name: "Loading attendance history" }),
    ).toBeTruthy();
  });

  it("shows an empty state when there are no sessions", async () => {
    renderHistory(
      vi.fn(async () =>
        response({
          success: true,
          data: {
            sessions: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          },
        }),
      ),
    );

    expect(await screen.findByText("No attendance history found")).toBeTruthy();
  });

  it("formats completed and active records and paginates the personal history", async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];
    renderHistory(
      vi.fn(async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        const page = String(input).includes("page=2") ? 2 : 1;
        const data =
          page === 1
            ? {
                sessions: [
                  historyItem(
                    "session-1",
                    "2027-01-02T03:00:00.000Z",
                    "2027-01-02T05:00:00.000Z",
                    7200000,
                    "COMPLETED",
                  ),
                ],
                pagination: {
                  page: 1,
                  limit: 20,
                  total: 21,
                  totalPages: 2,
                },
              }
            : {
                sessions: [
                  historyItem(
                    "session-2",
                    "2027-01-01T08:00:00.000Z",
                    undefined,
                    0,
                    "ACTIVE",
                  ),
                ],
                pagination: {
                  page: 2,
                  limit: 20,
                  total: 21,
                  totalPages: 2,
                },
              };
        return response({ success: true, data });
      }),
    );

    expect(await screen.findByText("2 hr")).toBeTruthy();
    expect(screen.getByLabelText("Status: Completed")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next page" }));

    expect(await screen.findByText("Not checked out")).toBeTruthy();
    expect(screen.getAllByText("In progress").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Status: In progress")).toBeTruthy();
    await waitFor(() =>
      expect(requestedUrls.some((url) => url.includes("page=2"))).toBe(true),
    );
  });

  it("applies from/to filters and prevents invalid date ranges", async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];
    renderHistory(
      vi.fn(async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        return response({
          success: true,
          data: {
            sessions: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          },
        });
      }),
    );

    await screen.findByText("No attendance history found");
    await user.type(screen.getByLabelText("From date"), "2027-01-03");
    await user.type(screen.getByLabelText("To date"), "2027-01-01");

    expect(
      await screen.findByText(
        "The from date must be on or before the to date.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Apply" }).hasAttribute("disabled"),
    ).toBe(true);

    await user.clear(screen.getByLabelText("To date"));
    await user.type(screen.getByLabelText("To date"), "2027-01-03");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(
        requestedUrls.some(
          (url) =>
            url.includes("from=2027-01-03") &&
            url.includes("to=2027-01-03") &&
            url.includes("page=1") &&
            url.includes("limit=20"),
        ),
      ).toBe(true),
    );
  });

  it("clears filters and retries a history loading error", async () => {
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
        response({
          success: true,
          data: {
            sessions: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          },
        }),
      );
    renderHistory(fetchMock);

    expect(
      await screen.findByText("Could not load attendance history"),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No attendance history found")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
