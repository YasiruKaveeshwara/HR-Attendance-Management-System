import { describe, expect, test } from "@jest/globals";
import express from "express";
import type {
  ParamsDictionary,
  RequestHandler,
} from "express-serve-static-core";
import type { ParsedQs } from "qs";
import request from "supertest";
import { z } from "zod";
import { createApp } from "../app.js";
import {
  type ValidatedRequestLocals,
  validateRequest,
} from "../middleware/validate-request.js";

const requestSchemas = {
  params: z.object({ itemId: z.string().regex(/^[a-z0-9-]+$/) }).strict(),
  query: z.object({ page: z.coerce.number().int().positive() }).strict(),
  body: z.object({ name: z.string().trim().min(1) }).strict(),
};

const validatedHandler: RequestHandler<
  ParamsDictionary,
  unknown,
  unknown,
  ParsedQs,
  ValidatedRequestLocals<typeof requestSchemas>
> = (_request, response) => {
  response.status(200).json(response.locals.validated);
};

const createValidationApp = () => {
  const apiRouter = express.Router();
  apiRouter.post(
    "/items/:itemId",
    validateRequest(requestSchemas),
    validatedHandler,
  );
  return createApp({ apiRouter });
};

describe("request validation middleware", () => {
  test("passes parsed params, query, and body values downstream", async () => {
    const response = await request(createValidationApp())
      .post("/api/v1/items/item-1?page=2")
      .send({ name: "  Clock-in  " });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      params: { itemId: "item-1" },
      query: { page: 2 },
      body: { name: "Clock-in" },
    });
  });

  test("returns safe field issues for missing and invalid values", async () => {
    const response = await request(createValidationApp())
      .post("/api/v1/items/item-1?page=0")
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "query.page" }),
        expect.objectContaining({ field: "body.name" }),
      ]),
    );
  });

  test("rejects unknown fields for strict request schemas", async () => {
    const response = await request(createValidationApp())
      .post("/api/v1/items/item-1?page=1")
      .send({ name: "Clock-in", isAdmin: true });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "body.isAdmin" }),
      ]),
    );
  });

  test("validates route parameters", async () => {
    const response = await request(createValidationApp())
      .post("/api/v1/items/invalid_id?page=1")
      .send({ name: "Clock-in" });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "params.itemId" }),
      ]),
    );
  });
});
