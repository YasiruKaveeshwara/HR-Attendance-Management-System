import type { Request, RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import type { UserRole } from "../models/user.js";
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from "./authenticate.js";

const getAuthenticatedRequest = (
  request: Request,
): AuthenticatedRequest & Request => request as AuthenticatedRequest & Request;

const requireAuthenticatedUser = (request: Request): AuthenticatedUser => {
  const authUser = getAuthenticatedRequest(request).authUser;
  if (authUser === undefined) {
    throw new AppError(
      401,
      ERROR_CODES.unauthorized,
      "Authentication is required.",
    );
  }
  return authUser;
};

export const authorize =
  (...allowedRoles: readonly UserRole[]): RequestHandler =>
  (request, _response, next) => {
    try {
      const authUser = requireAuthenticatedUser(request);
      if (!allowedRoles.includes(authUser.role)) {
        throw new AppError(
          403,
          ERROR_CODES.forbidden,
          "This account does not have permission to perform this action.",
        );
      }
      next();
    } catch (error) {
      next(error);
    }
  };

export const requirePasswordChanged: RequestHandler = (
  request,
  _response,
  next,
) => {
  try {
    const authUser = requireAuthenticatedUser(request);
    if (authUser.mustChangePassword) {
      throw new AppError(
        403,
        ERROR_CODES.passwordChangeRequired,
        "A password change is required before this action.",
      );
    }
    next();
  } catch (error) {
    next(error);
  }
};

export const allowPasswordChangeRoutes =
  (...allowedPaths: readonly string[]): RequestHandler =>
  (request, _response, next) => {
    try {
      const authUser = requireAuthenticatedUser(request);
      if (authUser.mustChangePassword && !allowedPaths.includes(request.path)) {
        throw new AppError(
          403,
          ERROR_CODES.passwordChangeRequired,
          "A password change is required before this action.",
        );
      }
      next();
    } catch (error) {
      next(error);
    }
  };
