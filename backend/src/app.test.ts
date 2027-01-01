import { afterEach, describe, expect, jest, test } from "@jest/globals";
import request from "supertest";
import app, { createApp } from "./app.js";

describe("Express app", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("can be imported without starting a server", () => {
    expect(typeof app).toBe("function");
    expect(typeof app.listen).toBe("function");
  });

  test("serves the liveness health endpoint with a request ID", async () => {
    const response = await request(createApp()).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { status: "ok" } });
    expect(response.headers["x-request-id"]).toEqual(expect.any(String));
  });

  test("allows credentialed CORS only for the configured exact origin", async () => {
    const application = createApp({ frontendOrigin: "http://localhost:3000" });

    const allowed = await request(application)
      .get("/api/v1/health")
      .set("Origin", "http://localhost:3000");
    const rejected = await request(application)
      .get("/api/v1/health")
      .set("Origin", "http://localhost:3001");

    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "http://localhost:3000",
    );
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");
    expect(rejected.headers["access-control-allow-origin"]).toBeUndefined();
  });

  test("returns a safe not-found response for unknown routes", async () => {
    const response = await request(createApp()).get("/unknown");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "The requested resource was not found.",
      },
    });
  });

  test("limits JSON request bodies", async () => {
    const response = await request(createApp())
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ value: "x".repeat(102400) }));

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("REQUEST_BODY_TOO_LARGE");
  });

  test("does not expose parser errors in responses", async () => {
    const response = await request(createApp())
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{invalid");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Request body must contain valid JSON.",
      },
    });
    expect(JSON.stringify(response.body)).not.toContain("SyntaxError");
  });
});
