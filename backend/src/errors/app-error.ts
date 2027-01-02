import type { ErrorCode } from "./error-codes.js";

export interface ApiErrorDetail {
  field: string;
  code: string;
}

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
  }
}
