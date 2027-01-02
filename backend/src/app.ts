import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Request, type Router } from "express";
import helmet from "helmet";
import {
  CORS_ALLOWED_HEADERS,
  CORS_ALLOWED_METHODS,
  CORS_PREFLIGHT_MAX_AGE_SECONDS,
  JSON_BODY_LIMIT,
} from "./config/http.js";
import { ERROR_CODES } from "./errors/error-codes.js";
import { errorHandler } from "./middleware/error-handler.js";
import { errorResponse, successResponse } from "./http/api-response.js";
import { requestProtection } from "./middleware/request-protection.js";

interface AppOptions {
  apiPrefix?: string;
  frontendOrigin?: string;
  apiRouter?: Router;
  apiRouters?: Router[];
}

const requestRoute = (request: Request): string => {
  const route = request.route?.path;
  return typeof route === "string" ? `${request.baseUrl}${route}` : "unmatched";
};

export const createApp = (options: AppOptions = {}): express.Express => {
  const apiPrefix = options.apiPrefix ?? "/api/v1";
  const application = express();

  application.use(cookieParser());
  application.use((_request, response, next) => {
    response.setHeader("X-Request-ID", randomUUID());
    next();
  });

  application.use((request, response, next) => {
    const startedAt = performance.now();

    response.once("finish", () => {
      console.log(
        JSON.stringify({
          level: "info",
          requestId: response.getHeader("X-Request-ID"),
          method: request.method,
          route: requestRoute(request),
          status: response.statusCode,
          durationMs: Math.round(performance.now() - startedAt),
        }),
      );
    });

    next();
  });

  application.use(
    cors({
      origin: (origin, callback) =>
        callback(null, origin === options.frontendOrigin),
      credentials: true,
      methods: [...CORS_ALLOWED_METHODS],
      allowedHeaders: [...CORS_ALLOWED_HEADERS],
      maxAge: CORS_PREFLIGHT_MAX_AGE_SECONDS,
    }),
  );
  application.use(helmet());
  application.use(express.json({ limit: JSON_BODY_LIMIT }));
  if (options.frontendOrigin !== undefined) {
    // Browser mutation protection is applied consistently before application routes.
    application.use(
      requestProtection({
        frontendOrigin: options.frontendOrigin,
      }),
    );
  }

  application.get(`${apiPrefix}/health`, (_request, response) => {
    response.status(200).json(successResponse({ status: "ok" }));
  });

  application.use(apiPrefix, options.apiRouter ?? express.Router());
  for (const router of options.apiRouters ?? []) {
    application.use(apiPrefix, router);
  }
  application.use((_request, response) => {
    response
      .status(404)
      .json(
        errorResponse(
          ERROR_CODES.notFound,
          "The requested resource was not found.",
        ),
      );
  });
  application.use(errorHandler);

  return application;
};

const app = createApp();

export default app;
