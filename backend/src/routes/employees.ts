import { Router, type RequestHandler } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { authorize, requirePasswordChanged } from "../middleware/authorize.js";
import { validateRequest } from "../middleware/validate-request.js";
import {
  createEmployeeSchema,
  employeeProfileParamsSchema,
  listEmployeesSchema,
  updateEmployeeSchema,
} from "../schemas/employee.js";
import {
  createEmployee,
  deactivateEmployee,
  getEmployeeProfile,
  listEmployees,
  updateEmployee,
} from "../services/employee-service.js";
import { successResponse } from "../http/api-response.js";
import type { AuthTokenOptions } from "../utils/token.js";

export interface EmployeeRouterOptions {
  token: AuthTokenOptions;
  cookieName: string;
  bcryptRounds: number;
}

export const createEmployeeRouter = (
  options: EmployeeRouterOptions,
): Router => {
  const router = Router();
  const createHandler: RequestHandler = async (request, response, next) => {
    try {
      const validated = response.locals.validated as {
        body: Parameters<typeof createEmployee>[0];
      };
      const employee = await createEmployee(validated.body, {
        bcryptRounds: options.bcryptRounds,
      });
      response.status(201).json(successResponse(employee, "Employee created."));
    } catch (error) {
      next(error);
    }
  };

  router.post(
    "/admin/employees",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("ADMIN"),
    requirePasswordChanged,
    validateRequest({ body: createEmployeeSchema }),
    createHandler,
  );

  const listHandler: RequestHandler = async (_request, response, next) => {
    try {
      const validated = response.locals.validated as {
        query: Parameters<typeof listEmployees>[0];
      };
      const result = await listEmployees(validated.query);
      response.status(200).json(successResponse(result));
    } catch (error) {
      next(error);
    }
  };

  router.get(
    "/admin/employees",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("ADMIN"),
    requirePasswordChanged,
    validateRequest({ query: listEmployeesSchema }),
    listHandler,
  );

  const profileHandler: RequestHandler = async (request, response, next) => {
    try {
      const validated = response.locals.validated as {
        params: { employeeId: string };
      };
      const profile = await getEmployeeProfile(validated.params.employeeId);
      response.status(200).json(successResponse(profile));
    } catch (error) {
      next(error);
    }
  };

  router.get(
    "/admin/employees/:employeeId",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("ADMIN"),
    requirePasswordChanged,
    validateRequest({ params: employeeProfileParamsSchema }),
    profileHandler,
  );

  const updateHandler: RequestHandler = async (request, response, next) => {
    try {
      const validated = response.locals.validated as {
        params: { employeeId: string };
        body: Parameters<typeof updateEmployee>[1];
      };
      const employee = await updateEmployee(
        validated.params.employeeId,
        validated.body,
      );
      response.status(200).json(successResponse(employee, "Employee updated."));
    } catch (error) {
      next(error);
    }
  };

  router.patch(
    "/admin/employees/:employeeId",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("ADMIN"),
    requirePasswordChanged,
    validateRequest({
      params: employeeProfileParamsSchema,
      body: updateEmployeeSchema,
    }),
    updateHandler,
  );

  const deactivateHandler: RequestHandler = async (request, response, next) => {
    try {
      const validated = response.locals.validated as {
        params: { employeeId: string };
      };
      const employee = await deactivateEmployee(validated.params.employeeId);
      response
        .status(200)
        .json(successResponse(employee, "Employee deactivated."));
    } catch (error) {
      next(error);
    }
  };

  router.patch(
    "/admin/employees/:employeeId/deactivate",
    authenticate({ token: options.token, cookieName: options.cookieName }),
    authorize("ADMIN"),
    requirePasswordChanged,
    validateRequest({ params: employeeProfileParamsSchema }),
    deactivateHandler,
  );

  return router;
};
