import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "../lib/api";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("typed API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns typed success data and includes credentials", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        success: true,
        data: { id: "user-1" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest<{ id: string }>("/auth/me")).resolves.toEqual({
      id: "user-1",
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.credentials).toBe("include");
  });

  it("adds the request-protection header for mutations", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        success: true,
        data: { loggedOut: true },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/auth/logout", { method: "POST" });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const headers = init.headers as Headers;
    expect(headers.get("X-CSRF-Token")).toBe("1");
  });

  it("maps backend error envelopes to ApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          {
            success: false,
            error: {
              code: "UNAUTHORIZED",
              message: "Authentication is required.",
            },
          },
          401,
        ),
      ),
    );

    await expect(apiRequest("/auth/me")).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      code: "UNAUTHORIZED",
    } satisfies Partial<ApiError>);
  });

  it("returns a safe fallback for non-JSON failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("gateway failure", { status: 502 })),
    );

    await expect(apiRequest("/health")).rejects.toMatchObject({
      status: 502,
      code: "REQUEST_FAILED",
    } satisfies Partial<ApiError>);
  });
});
