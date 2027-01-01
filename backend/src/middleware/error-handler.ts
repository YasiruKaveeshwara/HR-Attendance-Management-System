import mongoose from "mongoose";
import { ZodError } from "zod";
import type { ErrorRequestHandler, Request } from "express";
import { MAX_ERROR_DETAILS } from "../config/http.js";
import { AppError, type ApiErrorDetail } from "../errors/app-error.js";
import { ERROR_CODES, type ErrorCode } from "../errors/error-codes.js";
import { errorResponse } from "../http/api-response.js";

export interface MappedError {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: ApiErrorDetail[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const requestRoute = (request: Request): string => {
  const route = request.route?.path;
  return typeof route === "string" ? `${request.baseUrl}${route}` : "unmatched";
};

export const mapError = (error: unknown): MappedError => {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      statusCode: 400,
      code: ERROR_CODES.validationError,
      message: "Request validation failed.",
      details: error.issues.slice(0, MAX_ERROR_DETAILS).map((issue) => ({
        field: issue.path.map(String).join("."),
        code: issue.code,
      })),
    };
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      code: ERROR_CODES.validationError,
      message: "Request validation failed.",
      details: Object.keys(error.errors)
        .slice(0, MAX_ERROR_DETAILS)
        .map((field) => ({ field, code: "INVALID_VALUE" })),
    };
  }

  if (error instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      code: ERROR_CODES.badRequest,
      message: "A request value is invalid.",
      details: [{ field: error.path, code: "INVALID_VALUE" }],
    };
  }

  if (isRecord(error) && error.code === 11000) {
    return {
      statusCode: 409,
      code: ERROR_CODES.conflict,
      message: "A record with the supplied value already exists.",
    };
  }

  // Match JWT library error names without coupling this layer to a JWT implementation.
  if (
    isRecord(error) &&
    typeof error.name === "string" &&
    ["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(
      error.name,
    )
  ) {
    return {
      statusCode: 401,
      code: ERROR_CODES.invalidToken,
      message: "Authentication token is invalid or expired.",
    };
  }

  if (isRecord(error) && error.type === "entity.too.large") {
    return {
      statusCode: 413,
      code: ERROR_CODES.requestBodyTooLarge,
      message: "Request body is too large.",
    };
  }

  if (isRecord(error) && error.type === "entity.parse.failed") {
    return {
      statusCode: 400,
      code: ERROR_CODES.invalidJson,
      message: "Request body must contain valid JSON.",
    };
  }

  return {
    statusCode: 500,
    code: ERROR_CODES.internalServerError,
    message: "An unexpected error occurred.",
  };
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  next,
) => {
  // Express requires four parameters to distinguish error middleware from regular middleware.
  void next;
  const mapped = mapError(error);

  if (mapped.statusCode >= 500) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId: response.getHeader("X-Request-ID"),
        route: requestRoute(request),
        status: mapped.statusCode,
      }),
    );
  }

  response
    .status(mapped.statusCode)
    .json(errorResponse(mapped.code, mapped.message, mapped.details));
};
