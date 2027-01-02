import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";

export interface RequestProtectionOptions {
  frontendOrigin: string;
  requiredHeaderName?: string;
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const requestProtection =
  (options: RequestProtectionOptions): RequestHandler =>
  (request, _response, next) => {
    if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
      next();
      return;
    }

    try {
      const origin = request.get("Origin");
      if (origin !== undefined && origin.trim() !== options.frontendOrigin) {
        throw new AppError(
          403,
          ERROR_CODES.requestProtectionRejected,
          "The request origin is not allowed.",
        );
      }

      const headerName = options.requiredHeaderName ?? "X-CSRF-Token";
      const headerValue = request.get(headerName);
      if (typeof headerValue !== "string" || headerValue.trim().length === 0) {
        throw new AppError(
          403,
          ERROR_CODES.requestProtectionRejected,
          "The required request-protection header is missing.",
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
