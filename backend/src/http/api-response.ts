import type { ApiErrorDetail } from "../errors/app-error.js";
import type { ErrorCode } from "../errors/error-codes.js";

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiFailureResponse {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export const successResponse = <T>(
  data: T,
  message?: string,
): ApiSuccessResponse<T> => ({
  success: true,
  data,
  ...(message === undefined ? {} : { message }),
});

export const errorResponse = (
  code: ErrorCode,
  message: string,
  details?: ApiErrorDetail[],
): ApiFailureResponse => ({
  success: false,
  error: {
    code,
    message,
    ...(details === undefined ? {} : { details }),
  },
});
