// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TodayAttendanceDashboard } from "../features/attendance/today-attendance-dashboard";
import { queryKeys } from "../lib/query-keys";

const response = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const session = (
  id: string,
  checkInAt: string,
  checkOutAt: string | undefined,
  durationMs: number,
  status: "ACTIVE" | "COMPLETED" = "COMPLETED",
) => ({
  id,
  employeeId: "employee-1",
  checkInAt,
  ...(checkOutAt ? { checkOutAt } : {}),
  durationMs,
  status,
});

const summary = (
  completedSessions: ReturnType<typeof session>[] = [],
  activeSession: ReturnType<typeof session> | null = null,
  completedTotalMs = 0,
) => ({
  date: "2027-01-02",
  activeSession,
  completedSessions,
  completedTotalMs,
});

const renderDashboard = (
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
        <TodayAttendanceDashboard />
      </QueryClientProvider>,
    ),
  };
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("today attendance dashboard", () => {
  it("shows loading state while the attendance request is pending", () => {
    renderDashboard(vi.fn(() => new Promise<Response>(() => undefined)));

    expect(
      screen.getByRole("status", { name: "Loading today's attendance" }),
    ).toBeTruthy();
  });

  it("shows date context and empty state when there are no sessions", async () => {
    const fetchMock = vi.fn(async () =>
      response({ success: true, data: summary() }),
    );
    renderDashboard(fetchMock);

    expect(await screen.findByText("2027-01-02")).toBeTruthy();
    expect(screen.getByText("0 min")).toBeTruthy();
    expect(
      await screen.findByText("No attendance sessions today"),
    ).toBeTruthy();
    expect(screen.getByText(/displayed in UTC/i)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/attendance/me/today",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("shows one completed session and uses the backend completed total", async () => {
    renderDashboard(
      vi.fn(async () =>
        response({
          success: true,
          data: summary(
            [
              session(
                "session-1",
                "2027-01-02T03:00:00.000Z",
                "2027-01-02T04:00:00.000Z",
                60 * 60 * 1000,
              ),
            ],
            null,
            90 * 60 * 1000,
          ),
        }),
      ),
    );

    expect(await screen.findByText("Session 1")).toBeTruthy();
    expect(screen.getByText("1 hr 30 min")).toBeTruthy();
    expect(screen.getByText("1 hr")).toBeTruthy();
    expect(screen.getByLabelText("Status: Completed")).toBeTruthy();
    expect(
      screen.getByText(
        new Intl.DateTimeFormat("en-US", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "UTC",
        }).format(new Date("2027-01-02T03:00:00.000Z")),
      ),
    ).toBeTruthy();
  });

  it("lists multiple completed sessions in backend order", async () => {
    renderDashboard(
      vi.fn(async () =>
        response({
          success: true,
          data: summary(
            [
              session(
                "session-1",
                "2027-01-02T03:00:00.000Z",
                "2027-01-02T04:00:00.000Z",
                60 * 60 * 1000,
              ),
              session(
                "session-2",
                "2027-01-02T05:00:00.000Z",
                "2027-01-02T07:30:00.000Z",
                150 * 60 * 1000,
              ),
            ],
            null,
            210 * 60 * 1000,
          ),
        }),
      ),
    );

    expect(await screen.findByText("Session 1")).toBeTruthy();
    expect(screen.getByText("Session 2")).toBeTruthy();
    expect(screen.getByText("3 hr 30 min")).toBeTruthy();
  });

  it("shows an active session with elapsed time based only on the server check-in", async () => {
    vi.spyOn(Date, "now").mockReturnValue(
      Date.parse("2027-01-02T08:10:30.000Z"),
    );
    renderDashboard(
      vi.fn(async () =>
        response({
          success: true,
          data: summary(
            [],
            session(
              "session-active",
              "2027-01-02T08:00:00.000Z",
              undefined,
              0,
              "ACTIVE",
            ),
          ),
        }),
      ),
    );

    expect(await screen.findByText("Current session")).toBeTruthy();
    expect(screen.getByLabelText("Status: In progress")).toBeTruthy();
    expect(screen.getByText("No completed sessions yet.")).toBeTruthy();
    expect(screen.queryByText("Session duration")).toBeNull();
    expect(screen.queryByRole("button", { name: "Check in" })).toBeNull();
    expect(
      screen.getByRole("timer", { name: "Elapsed session time" }).textContent,
    ).toBe("00:10:30");
  });

  it("checks in without client-supplied identity or time and refreshes attendance queries", async () => {
    const user = userEvent.setup();
    let active = false;
    let resolveCheckIn: (value: Response) => void = () => undefined;
    const pendingCheckIn = new Promise<Response>((resolve) => {
      resolveCheckIn = (value) => {
        active = true;
        resolve(value);
      };
    });
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") return pendingCheckIn;
        return response({
          success: true,
          data: active
            ? summary(
                [],
                session(
                  "session-active",
                  "2027-01-02T08:00:00.000Z",
                  undefined,
                  0,
                  "ACTIVE",
                ),
              )
            : summary(),
        });
      },
    );
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const historyKey = queryKeys.attendance.history({ page: 1, limit: 20 });
    queryClient.setQueryData(historyKey, { sessions: [], pagination: {} });
    renderDashboard(fetchMock, queryClient);

    await user.click(await screen.findByRole("button", { name: "Check in" }));
    const pendingButton = await screen.findByRole("button", {
      name: "Checking in...",
    });
    expect(pendingButton.hasAttribute("disabled")).toBe(true);

    const postCall = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST",
    );
    expect(postCall).toBeTruthy();
    const [postUrl, postInit] = postCall as [RequestInfo | URL, RequestInit];
    expect(String(postUrl)).toBe(
      "http://localhost:5000/api/v1/attendance/check-in",
    );
    expect(JSON.parse(String(postInit.body))).toEqual({});

    resolveCheckIn(
      response(
        {
          success: true,
          data: {
            id: "session-active",
            employeeId: "employee-1",
            checkInAt: "2027-01-02T08:00:00.000Z",
            status: "ACTIVE",
          },
        },
        201,
      ),
    );

    expect(
      await screen.findByText(
        "Check-in recorded. Today's attendance has been refreshed.",
      ),
    ).toBeTruthy();
    expect(await screen.findByText("Current session")).toBeTruthy();
    expect(queryClient.getQueryState(historyKey)?.isInvalidated).toBe(true);
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
    ).toHaveLength(1);
  });

  it("handles a check-in conflict and refreshes the active-session state", async () => {
    const user = userEvent.setup();
    let active = false;
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          active = true;
          return response(
            {
              success: false,
              error: {
                code: "ATTENDANCE_ALREADY_ACTIVE",
                message: "An active attendance session already exists.",
              },
            },
            409,
          );
        }
        return response({
          success: true,
          data: active
            ? summary(
                [],
                session(
                  "session-active",
                  "2027-01-02T08:00:00.000Z",
                  undefined,
                  0,
                  "ACTIVE",
                ),
              )
            : summary(),
        });
      },
    );
    renderDashboard(fetchMock);

    await user.click(await screen.findByRole("button", { name: "Check in" }));

    expect(
      await screen.findByText(
        "An active attendance session already exists. Today's attendance has been refreshed.",
      ),
    ).toBeTruthy();
    expect(await screen.findByText("Current session")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check in" })).toBeNull();
  });

  it("checks out only when active, is pending-safe, and displays the authoritative duration", async () => {
    const user = userEvent.setup();
    let active = true;
    let resolveCheckOut: (value: Response) => void = () => undefined;
    const pendingCheckOut = new Promise<Response>((resolve) => {
      resolveCheckOut = resolve;
    });
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (
          init?.method === "POST" &&
          String(_input).endsWith("/attendance/check-out")
        ) {
          return pendingCheckOut;
        }
        if (
          init?.method === "POST" &&
          String(_input).endsWith("/attendance/check-in")
        ) {
          active = true;
        }
        return response({
          success: true,
          data: active
            ? summary(
                [],
                session(
                  "session-active",
                  "2027-01-02T08:00:00.000Z",
                  undefined,
                  0,
                  "ACTIVE",
                ),
              )
            : summary(
                [
                  session(
                    "session-active",
                    "2027-01-02T08:00:00.000Z",
                    "2027-01-02T09:30:00.000Z",
                    90 * 60 * 1000,
                  ),
                ],
                null,
                90 * 60 * 1000,
              ),
        });
      },
    );
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const historyKey = queryKeys.attendance.history({ page: 1, limit: 20 });
    queryClient.setQueryData(historyKey, { sessions: [], pagination: {} });
    renderDashboard(fetchMock, queryClient);

    await screen.findByText("Current session");
    await user.click(await screen.findByRole("button", { name: "Check out" }));
    const pendingButton = await screen.findByRole("button", {
      name: "Checking out...",
    });
    expect(pendingButton.hasAttribute("disabled")).toBe(true);

    const postCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).endsWith("/attendance/check-out") &&
        init?.method === "POST",
    );
    expect(postCall).toBeTruthy();
    const [postUrl, postInit] = postCall as [RequestInfo | URL, RequestInit];
    expect(String(postUrl)).toBe(
      "http://localhost:5000/api/v1/attendance/check-out",
    );
    expect(JSON.parse(String(postInit.body))).toEqual({});

    active = false;
    resolveCheckOut(
      response(
        {
          success: true,
          data: {
            id: "session-active",
            employeeId: "employee-1",
            checkInAt: "2027-01-02T08:00:00.000Z",
            checkOutAt: "2027-01-02T09:30:00.000Z",
            durationMs: 90 * 60 * 1000,
            status: "COMPLETED",
          },
        },
        200,
      ),
    );

    expect(
      await screen.findByText(/Final session duration: 1 hr 30 min/i),
    ).toBeTruthy();
    expect(await screen.findByText("Session 1")).toBeTruthy();
    expect(queryClient.getQueryState(historyKey)?.isInvalidated).toBe(true);
  });

  it("shows no-active-session conflict and refreshes today's state", async () => {
    const user = userEvent.setup();
    let active = true;
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          active = false;
          return response(
            {
              success: false,
              error: {
                code: "ATTENDANCE_NOT_ACTIVE",
                message: "No active attendance session exists.",
              },
            },
            409,
          );
        }
        return response({
          success: true,
          data: active
            ? summary(
                [],
                session(
                  "session-active",
                  "2027-01-02T08:00:00.000Z",
                  undefined,
                  0,
                  "ACTIVE",
                ),
              )
            : summary(),
        });
      },
    );
    renderDashboard(fetchMock);

    await screen.findByText("Current session");
    await user.click(await screen.findByRole("button", { name: "Check out" }));

    expect(
      await screen.findByText(
        "No active attendance session exists. Today's attendance has been refreshed.",
      ),
    ).toBeTruthy();
    expect(
      await screen.findByText("No attendance sessions today"),
    ).toBeTruthy();
  });

  it("shows errors and can retry the failed attendance request", async () => {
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
      .mockResolvedValueOnce(response({ success: true, data: summary() }));
    renderDashboard(fetchMock);

    expect(
      await screen.findByText("Could not load today's attendance"),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByText("No attendance sessions today"),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
