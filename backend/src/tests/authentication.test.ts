import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "@jest/globals";
import express, { type RequestHandler } from "express";
import request from "supertest";
import cookieParser from "cookie-parser";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { UserModel } from "../models/user.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../middleware/authenticate.js";
import { errorHandler } from "../middleware/error-handler.js";
import { signAuthToken, type AuthTokenOptions } from "../utils/token.js";

const tokenOptions: AuthTokenOptions = {
  secret: "authentication-test-secret-at-least-32-chars",
  issuer: "lesstaxi-hr-api",
  audience: "lesstaxi-hr-web",
  expiresIn: "1h",
};

const createProtectedApp = () => {
  const app = express();
  app.use(cookieParser());

  const protectedRoute: RequestHandler = (expressRequest, response) => {
    const authRequest = expressRequest as typeof expressRequest &
      AuthenticatedRequest;
    response.json({ success: true, data: authRequest.authUser });
  };

  app.get(
    "/protected",
    authenticate({ token: tokenOptions, cookieName: "lt_session" }),
    protectedRoute,
  );
  app.use(errorHandler);
  return app;
};

describe("authentication middleware", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("authentication_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("rejects a request with no authentication cookie", async () => {
    const response = await request(createProtectedApp()).get("/protected");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  test("rejects invalid, wrong-signature, and expired cookies", async () => {
    const app = createProtectedApp();
    const invalid = await request(app)
      .get("/protected")
      .set("Cookie", "lt_session=not-a-jwt");
    const wrongSignature = signAuthToken("507f1f77bcf86cd799439011", "ADMIN", {
      ...tokenOptions,
      secret: "wrong-signing-secret-at-least-32-chars",
    });
    const wrong = await request(app)
      .get("/protected")
      .set("Cookie", `lt_session=${wrongSignature}`);
    const expired = signAuthToken("507f1f77bcf86cd799439011", "ADMIN", {
      ...tokenOptions,
      expiresIn: "1s",
    });

    await new Promise((resolve) => setTimeout(resolve, 1100));
    const expiredResponse = await request(app)
      .get("/protected")
      .set("Cookie", `lt_session=${expired}`);

    expect(invalid.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(expiredResponse.status).toBe(401);
  });

  test("rejects deleted and inactive users despite valid tokens", async () => {
    const app = createProtectedApp();
    const deletedId = "507f1f77bcf86cd799439011";
    const deletedToken = signAuthToken(deletedId, "ADMIN", tokenOptions);
    const deleted = await request(app)
      .get("/protected")
      .set("Cookie", `lt_session=${deletedToken}`);

    const inactiveUser = await UserModel.create({
      fullName: "Inactive User",
      email: "inactive@example.com",
      passwordHash: "hashed-password",
      role: "EMPLOYEE",
      employeeCode: "EMP-INACTIVE",
      department: "Support",
      designation: "Employee",
      isActive: false,
    });
    const inactiveToken = signAuthToken(
      String(inactiveUser._id),
      "EMPLOYEE",
      tokenOptions,
    );
    const inactive = await request(app)
      .get("/protected")
      .set("Cookie", `lt_session=${inactiveToken}`);

    expect(deleted.status).toBe(401);
    expect(inactive.status).toBe(401);
  });

  test("attaches current database user state for valid admin and employee tokens", async () => {
    const app = createProtectedApp();
    const admin = await UserModel.create({
      fullName: "Current Administrator",
      email: "current-admin@example.com",
      passwordHash: "hashed-password",
      role: "ADMIN",
      isActive: true,
    });
    const employee = await UserModel.create({
      fullName: "Current Employee",
      email: "current-employee@example.com",
      passwordHash: "hashed-password",
      role: "EMPLOYEE",
      employeeCode: "EMP-CURRENT",
      department: "Engineering",
      designation: "Engineer",
      isActive: true,
    });

    const adminToken = signAuthToken(
      String(admin._id),
      "EMPLOYEE",
      tokenOptions,
    );
    const adminResponse = await request(app)
      .get("/protected")
      .set("Cookie", `lt_session=${adminToken}`);
    const employeeToken = signAuthToken(
      String(employee._id),
      "ADMIN",
      tokenOptions,
    );
    const employeeResponse = await request(app)
      .get("/protected")
      .set("Cookie", `lt_session=${employeeToken}`);

    expect(adminResponse.status).toBe(200);
    expect(adminResponse.body.data).toMatchObject({
      id: String(admin._id),
      role: "ADMIN",
      isActive: true,
    });
    expect(employeeResponse.status).toBe(200);
    expect(employeeResponse.body.data).toMatchObject({
      id: String(employee._id),
      role: "EMPLOYEE",
      isActive: true,
    });
  });
});
