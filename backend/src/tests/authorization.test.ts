import { describe, expect, test } from "@jest/globals";
import express, { type RequestHandler, type Response } from "express";
import request from "supertest";
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from "../middleware/authenticate.js";
import {
  allowPasswordChangeRoutes,
  authorize,
  requirePasswordChanged,
} from "../middleware/authorize.js";
import { errorHandler } from "../middleware/error-handler.js";

const attachUser =
  (user: AuthenticatedUser): RequestHandler =>
  (expressRequest, _response, next) => {
    Object.assign(expressRequest, {
      authUser: user,
    } satisfies AuthenticatedRequest);
    next();
  };

const successHandler = (
  _request: express.Request,
  response: Response,
): void => {
  response.json({ success: true });
};

const createAdmin = (
  overrides: Partial<AuthenticatedUser> = {},
): AuthenticatedUser => ({
  id: "507f1f77bcf86cd799439011",
  role: "ADMIN",
  isActive: true,
  mustChangePassword: false,
  fullName: "Admin User",
  email: "admin@example.com",
  ...overrides,
});

const createEmployee = (
  overrides: Partial<AuthenticatedUser> = {},
): AuthenticatedUser =>
  createAdmin({
    id: "507f191e810c19729de860ea",
    role: "EMPLOYEE",
    fullName: "Employee User",
    email: "employee@example.com",
    employeeCode: "EMP-TEST",
    department: "Engineering",
    designation: "Engineer",
    ...overrides,
  });

describe("authorization middleware", () => {
  test("requires authentication before role checks", async () => {
    const app = express();
    app.get("/admin", authorize("ADMIN"), successHandler);
    app.use(errorHandler);

    const response = await request(app).get("/admin");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  test("allows only the configured role", async () => {
    const app = express();
    app.get(
      "/admin",
      attachUser(createAdmin()),
      authorize("ADMIN"),
      successHandler,
    );
    app.get(
      "/employee",
      attachUser(createEmployee()),
      authorize("EMPLOYEE"),
      successHandler,
    );
    app.use(errorHandler);

    const adminResponse = await request(app).get("/admin");
    const employeeResponse = await request(app).get("/employee");

    expect(adminResponse.status).toBe(200);
    expect(employeeResponse.status).toBe(200);
  });

  test("denies a role outside the permission matrix", async () => {
    const app = express();
    app.get(
      "/admin",
      attachUser(createEmployee()),
      authorize("ADMIN"),
      successHandler,
    );
    app.use(errorHandler);

    const response = await request(app).get("/admin");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  test("blocks temporary-password users until password change is complete", async () => {
    const app = express();
    app.get(
      "/ordinary",
      attachUser(createEmployee({ mustChangePassword: true })),
      requirePasswordChanged,
      successHandler,
    );
    app.use(errorHandler);

    const response = await request(app).get("/ordinary");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  test("allows password-change routes and blocks other routes for temporary users", async () => {
    const app = express();
    const temporaryEmployee = createEmployee({ mustChangePassword: true });
    app.get(
      "/auth/me",
      attachUser(temporaryEmployee),
      allowPasswordChangeRoutes(
        "/auth/me",
        "/auth/change-password",
        "/auth/logout",
      ),
      successHandler,
    );
    app.get(
      "/attendance/today",
      attachUser(temporaryEmployee),
      allowPasswordChangeRoutes(
        "/auth/me",
        "/auth/change-password",
        "/auth/logout",
      ),
      successHandler,
    );
    app.use(errorHandler);

    const allowedResponse = await request(app).get("/auth/me");
    const blockedResponse = await request(app).get("/attendance/today");

    expect(allowedResponse.status).toBe(200);
    expect(blockedResponse.status).toBe(403);
    expect(blockedResponse.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  test("permits ordinary routes after mandatory password change", async () => {
    const app = express();
    app.get(
      "/ordinary",
      attachUser(createEmployee()),
      requirePasswordChanged,
      successHandler,
    );
    app.use(errorHandler);

    const response = await request(app).get("/ordinary");

    expect(response.status).toBe(200);
  });
});
