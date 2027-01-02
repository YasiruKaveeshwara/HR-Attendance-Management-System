import { describe, expect, test } from "@jest/globals";
import mongoose from "mongoose";
import { z } from "zod";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { mapError } from "./error-handler.js";

describe("API error mapping", () => {
  test("preserves safe application error details", () => {
    const mapped = mapError(
      new AppError(403, ERROR_CODES.forbidden, "Request is not allowed."),
    );

    expect(mapped).toMatchObject({
      statusCode: 403,
      code: ERROR_CODES.forbidden,
      message: "Request is not allowed.",
    });
  });

  test("maps Zod errors to bounded field metadata without submitted values", () => {
    const result = z.number().safeParse("private-value");
    if (result.success) {
      throw new Error("Expected Zod parsing to fail.");
    }

    const mapped = mapError(result.error);

    expect(mapped.statusCode).toBe(400);
    expect(mapped.code).toBe(ERROR_CODES.validationError);
    expect(JSON.stringify(mapped)).not.toContain("private-value");
  });

  test("maps Mongoose validation and cast errors safely", async () => {
    const schema = new mongoose.Schema({
      requiredField: { type: String, required: true },
    });
    const model = mongoose.model("ErrorHandlerValidationTest", schema);
    const validationError = await new model({}).validate().then(
      () => undefined,
      (error: unknown) => error,
    );
    const castError = new mongoose.Error.CastError(
      "ObjectId",
      "invalid-id",
      "employeeId",
    );

    expect(mapError(validationError)).toMatchObject({
      statusCode: 400,
      code: ERROR_CODES.validationError,
      details: [{ field: "requiredField", code: "INVALID_VALUE" }],
    });
    expect(mapError(castError)).toMatchObject({
      statusCode: 400,
      code: ERROR_CODES.badRequest,
      details: [{ field: "employeeId", code: "INVALID_VALUE" }],
    });
  });

  test("maps duplicate keys and JWT errors to stable codes", () => {
    const duplicateError = Object.assign(new Error("duplicate private value"), {
      code: 11000,
    });
    const tokenError = Object.assign(new Error("private token detail"), {
      name: "TokenExpiredError",
    });

    expect(mapError(duplicateError)).toMatchObject({
      statusCode: 409,
      code: ERROR_CODES.conflict,
    });
    expect(mapError(tokenError)).toMatchObject({
      statusCode: 401,
      code: ERROR_CODES.invalidToken,
    });
  });

  test("returns a generic response for unexpected errors", () => {
    expect(mapError(new Error("private implementation detail"))).toEqual({
      statusCode: 500,
      code: ERROR_CODES.internalServerError,
      message: "An unexpected error occurred.",
    });
  });
});
