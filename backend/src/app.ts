import { randomUUID } from "node:crypto";
import cors from "cors";
import express, { type ErrorRequestHandler, type Request } from "express";
import helmet from "helmet";

interface AppOptions {
  apiPrefix?: string;
  frontendOrigin?: string;
}

const requestRoute = (request: Request): string => {
  const route = request.route?.path;
  return typeof route === "string" ? `${request.baseUrl}${route}` : "unmatched";
};

const safeErrorHandler: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  next,
) => {
  void next;
  const errorType =
    typeof error === "object" && error !== null && "type" in error
      ? error.type
      : undefined;
  const status =
    errorType === "entity.too.large"
      ? 413
      : errorType === "entity.parse.failed"
        ? 400
        : 500;

  console.error(
    JSON.stringify({
      level: "error",
      requestId: response.getHeader("X-Request-ID"),
      route: requestRoute(request),
      status,
    }),
  );

  response.status(status).json({
    success: false,
    error: {
      code:
        status === 413
          ? "REQUEST_BODY_TOO_LARGE"
          : status === 400
            ? "INVALID_JSON"
            : "INTERNAL_SERVER_ERROR",
      message:
        status === 413
          ? "Request body is too large."
          : status === 400
            ? "Request body must contain valid JSON."
            : "An unexpected error occurred.",
    },
  });
};

export const createApp = (options: AppOptions = {}): express.Express => {
  const apiPrefix = options.apiPrefix ?? "/api/v1";
  const application = express();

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
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token"],
      maxAge: 600,
    }),
  );
  application.use(helmet());
  application.use(express.json({ limit: "100kb" }));

  application.get(`${apiPrefix}/health`, (_request, response) => {
    response.status(200).json({
      success: true,
      data: { status: "ok" },
    });
  });

  application.use((_request, response) => {
    response.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "The requested resource was not found.",
      },
    });
  });
  application.use(safeErrorHandler);

  return application;
};

const app = createApp();

export default app;
