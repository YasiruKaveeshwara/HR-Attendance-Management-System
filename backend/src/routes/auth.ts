import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { errorResponse, successResponse } from "../http/api-response.js";
import { validateRequest } from "../middleware/validate-request.js";
import { loginSchema, passwordChangeSchema } from "../schemas/auth.js";
import { changePassword, loginUser } from "../services/auth-service.js";
import type { AuthCookieOptions } from "../utils/cookie.js";
import { clearAuthCookie, setAuthCookie } from "../utils/cookie.js";
import type { AuthTokenOptions } from "../utils/token.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../middleware/authenticate.js";

export interface AuthRouterOptions {
  token: AuthTokenOptions;
  cookie: AuthCookieOptions;
  loginRateLimitWindowMs: number;
  loginRateLimitMax: number;
  bcryptRounds: number;
}

export const createAuthRouter = (options: AuthRouterOptions): Router => {
  const router = Router();
  const loginRateLimiter = rateLimit({
    windowMs: options.loginRateLimitWindowMs,
    limit: options.loginRateLimitMax,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response
        .status(429)
        .json(
          errorResponse(
            ERROR_CODES.tooManyRequests,
            "Too many login attempts.",
          ),
        );
    },
  });

  const loginHandler: RequestHandler = async (request, response, next) => {
    try {
      const validated = response.locals.validated as {
        body: { email: string; password: string };
      };
      const result = await loginUser(validated.body, {
        token: options.token,
      });

      setAuthCookie(response, result.token, options.cookie);
      response
        .status(200)
        .json(successResponse(result.user, "Login successful."));
    } catch (error) {
      next(error);
    }
  };

  router.post(
    "/auth/login",
    loginRateLimiter,
    validateRequest({ body: loginSchema }),
    loginHandler,
  );

  const meHandler: RequestHandler = (request, response) => {
    const authRequest = request as typeof request & AuthenticatedRequest;
    response
      .status(200)
      .json(successResponse(authRequest.authUser, "Current user."));
  };

  router.get(
    "/auth/me",
    authenticate({ token: options.token, cookieName: options.cookie.name }),
    meHandler,
  );

  const logoutHandler: RequestHandler = (_request, response) => {
    // Logout is idempotent: clearing a missing cookie is still a successful logout.
    clearAuthCookie(response, options.cookie);
    response.status(200).json(successResponse({ loggedOut: true }));
  };

  router.post("/auth/logout", logoutHandler);

  const passwordChangeHandler: RequestHandler = async (
    request,
    response,
    next,
  ) => {
    try {
      const authRequest = request as typeof request & AuthenticatedRequest;
      const validated = response.locals.validated as {
        body: { currentPassword: string; newPassword: string };
      };
      if (authRequest.authUser === undefined) {
        throw new AppError(
          401,
          ERROR_CODES.unauthorized,
          "Authentication is required.",
        );
      }

      const user = await changePassword(
        authRequest.authUser.id,
        validated.body.currentPassword,
        validated.body.newPassword,
        options.bcryptRounds,
      );
      response
        .status(200)
        .json(successResponse(user, "Password changed successfully."));
    } catch (error) {
      next(error);
    }
  };

  router.post(
    "/auth/change-password",
    authenticate({ token: options.token, cookieName: options.cookie.name }),
    validateRequest({ body: passwordChangeSchema }),
    passwordChangeHandler,
  );

  return router;
};
