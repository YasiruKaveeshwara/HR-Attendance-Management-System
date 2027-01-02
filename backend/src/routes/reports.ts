import { Router, type RequestHandler } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { authorize, requirePasswordChanged } from "../middleware/authorize.js";
import { validateRequest } from "../middleware/validate-request.js";
import { monthlyReportQuerySchema } from "../schemas/report.js";
import { getMonthlyAttendanceReport } from "../services/report-service.js";
import { successResponse } from "../http/api-response.js";
import type { AuthTokenOptions } from "../utils/token.js";

export interface ReportRouterOptions {
  token: AuthTokenOptions;
  cookieName: string;
  appTimeZone: string;
}

export const createReportRouter = (options: ReportRouterOptions): Router => {
  const router = Router();

  const reportHandler: RequestHandler = async (_request, response, next) => {
    try {
      const validated = response.locals.validated as {
        query: {
          employeeId: string;
          month: string;
        };
      };
      const report = await getMonthlyAttendanceReport(
        validated.query.employeeId,
        validated.query.month,
        options.appTimeZone,
      );
      response.status(200).json(successResponse(report));
    } catch (error) {
      next(error);
    }
  };

  router.get(
    "/admin/reports/attendance",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("ADMIN"),
    requirePasswordChanged,
    validateRequest({ query: monthlyReportQuerySchema }),
    reportHandler,
  );

  return router;
};
