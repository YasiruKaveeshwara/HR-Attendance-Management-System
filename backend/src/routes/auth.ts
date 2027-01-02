import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { ERROR_CODES } from "../errors/error-codes.js";
import { errorResponse, successResponse } from "../http/api-response.js";
import { validateRequest } from "../middleware/validate-request.js";
import { loginSchema } from "../schemas/auth.js";
import { loginUser } from "../services/auth-service.js";
import type { AuthCookieOptions } from "../utils/cookie.js";
import { setAuthCookie } from "../utils/cookie.js";
import type { AuthTokenOptions } from "../utils/token.js";

export interface AuthRouterOptions {
  token: AuthTokenOptions;
  cookie: AuthCookieOptions;
  loginRateLimitWindowMs: number;
  loginRateLimitMax: number;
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

  return router;
};
