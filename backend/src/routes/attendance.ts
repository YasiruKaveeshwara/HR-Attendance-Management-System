import { Router, type RequestHandler } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { authorize, requirePasswordChanged } from "../middleware/authorize.js";
import { validateRequest } from "../middleware/validate-request.js";
import {
  attendanceHistorySchema,
  checkInSchema,
  checkOutSchema,
} from "../schemas/attendance.js";
import {
  checkInEmployee,
  checkOutEmployee,
  getTodayAttendance,
  getAttendanceHistory,
} from "../services/attendance-service.js";
import { successResponse } from "../http/api-response.js";
import type { AuthTokenOptions } from "../utils/token.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";

export interface AttendanceRouterOptions {
  token: AuthTokenOptions;
  cookieName: string;
  appTimeZone?: string;
}

export const createAttendanceRouter = (
  options: AttendanceRouterOptions,
): Router => {
  const router = Router();

  const checkInHandler: RequestHandler = async (request, response, next) => {
    try {
      const authRequest = request as typeof request & AuthenticatedRequest;
      if (authRequest.authUser === undefined) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      const session = await checkInEmployee(authRequest.authUser.id);
      response.status(201).json(successResponse(session, "Check-in recorded."));
    } catch (error) {
      next(error);
    }
  };

  router.post(
    "/attendance/check-in",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("EMPLOYEE"),
    requirePasswordChanged,
    validateRequest({ body: checkInSchema }),
    checkInHandler,
  );

  const checkOutHandler: RequestHandler = async (request, response, next) => {
    try {
      const authRequest = request as typeof request & AuthenticatedRequest;
      if (authRequest.authUser === undefined) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      const session = await checkOutEmployee(authRequest.authUser.id);
      response
        .status(200)
        .json(successResponse(session, "Check-out recorded."));
    } catch (error) {
      next(error);
    }
  };

  router.post(
    "/attendance/check-out",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("EMPLOYEE"),
    requirePasswordChanged,
    validateRequest({ body: checkOutSchema }),
    checkOutHandler,
  );

  const todayHandler: RequestHandler = async (request, response, next) => {
    try {
      const authRequest = request as typeof request & AuthenticatedRequest;
      if (authRequest.authUser === undefined) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      const summary = await getTodayAttendance(
        authRequest.authUser.id,
        options.appTimeZone ?? "Asia/Colombo",
      );
      response.status(200).json(successResponse(summary));
    } catch (error) {
      next(error);
    }
  };

  router.get(
    "/attendance/me/today",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("EMPLOYEE"),
    requirePasswordChanged,
    todayHandler,
  );

  const historyHandler: RequestHandler = async (request, response, next) => {
    try {
      const authRequest = request as typeof request & AuthenticatedRequest;
      if (authRequest.authUser === undefined) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      const validated = response.locals.validated as {
        query: Parameters<typeof getAttendanceHistory>[2];
      };
      const history = await getAttendanceHistory(
        authRequest.authUser.id,
        options.appTimeZone ?? "Asia/Colombo",
        validated.query,
      );
      response.status(200).json(successResponse(history));
    } catch (error) {
      next(error);
    }
  };

  router.get(
    "/attendance/me/history",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("EMPLOYEE"),
    requirePasswordChanged,
    validateRequest({ query: attendanceHistorySchema }),
    historyHandler,
  );

  return router;
};
