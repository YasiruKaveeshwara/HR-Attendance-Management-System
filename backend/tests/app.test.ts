import { afterEach, describe, expect, jest, test } from "@jest/globals";
import express from "express";
import request from "supertest";
import app, { createApp } from "../src/app.js";
import { AppError } from "../src/errors/app-error.js";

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

  test("maps application errors to stable API responses", async () => {
    const apiRouter = express.Router();
    apiRouter.get("/conflict", (_request, _response, next) => {
      next(
        new AppError(
          409,
          "CONFLICT",
          "The operation conflicts with current state.",
        ),
      );
    });

    const response = await request(createApp({ apiRouter })).get(
      "/api/v1/conflict",
    );

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "CONFLICT",
        message: "The operation conflicts with current state.",
      },
    });
  });

  test("maps unexpected errors to a generic response without a stack trace", async () => {
    const apiRouter = express.Router();
    apiRouter.get("/failure", (_request, _response, next) => {
      next(new Error("sensitive internal detail"));
    });

    const response = await request(createApp({ apiRouter })).get(
      "/api/v1/failure",
    );

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      },
    });
    expect(JSON.stringify(response.body)).not.toContain(
      "sensitive internal detail",
    );
  });
});
