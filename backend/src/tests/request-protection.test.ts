import { describe, expect, test } from "@jest/globals";
import express, { type RequestHandler } from "express";
import request from "supertest";
import { createApp } from "../app.js";
import { errorHandler } from "../middleware/error-handler.js";
import { requestProtection } from "../middleware/request-protection.js";

const successMutation: RequestHandler = (_request, response) => {
  response.status(200).json({ success: true });
};

describe("cookie mutation request protection", () => {
  test("allows a trusted origin with the custom request header", async () => {
    const apiRouter = express.Router();
    apiRouter.post("/protected", successMutation);
    const app = createApp({
      frontendOrigin: "https://app.example.com",
      apiRouter,
    });

    const response = await request(app)
      .post("/api/v1/protected")
      .set("Origin", "https://app.example.com")
      .set("X-CSRF-Token", "1");

    expect(response.status).toBe(200);
  });

  test("rejects a foreign origin even with the custom header", async () => {
    const apiRouter = express.Router();
    apiRouter.post("/protected", successMutation);
    const app = createApp({
      frontendOrigin: "https://app.example.com",
      apiRouter,
    });

    const response = await request(app)
      .post("/api/v1/protected")
      .set("Origin", "https://attacker.example.com")
      .set("X-CSRF-Token", "1");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("REQUEST_PROTECTION_REJECTED");
  });

  test("rejects a trusted-origin mutation without the custom header", async () => {
    const apiRouter = express.Router();
    apiRouter.post("/protected", successMutation);
    const app = createApp({
      frontendOrigin: "https://app.example.com",
      apiRouter,
    });

    const response = await request(app)
      .post("/api/v1/protected")
      .set("Origin", "https://app.example.com");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("REQUEST_PROTECTION_REJECTED");
  });

  test("allows safe GET requests without a mutation header", async () => {
    const apiRouter = express.Router();
    apiRouter.get("/safe", (_request, response) => {
      response.status(200).json({ success: true });
    });
    const app = createApp({
      frontendOrigin: "https://app.example.com",
      apiRouter,
    });

    const response = await request(app).get("/api/v1/safe");

    expect(response.status).toBe(200);
  });

  test("exposes the stable protection error through the final error middleware", async () => {
    const app = express();
    app.use(
      requestProtection({
        frontendOrigin: "https://app.example.com",
      }),
    );
    app.post("/protected", successMutation);
    app.use(errorHandler);

    const response = await request(app).post("/protected");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("REQUEST_PROTECTION_REJECTED");
  });
});
