export const ERROR_CODES = {
  badRequest: "BAD_REQUEST",
  validationError: "VALIDATION_ERROR",
  unauthorized: "UNAUTHORIZED",
  forbidden: "FORBIDDEN",
  invalidCredentials: "INVALID_CREDENTIALS",
  passwordNotChanged: "PASSWORD_NOT_CHANGED",
  requestProtectionRejected: "REQUEST_PROTECTION_REJECTED",
  attendanceAlreadyActive: "ATTENDANCE_ALREADY_ACTIVE",
  attendanceNotActive: "ATTENDANCE_NOT_ACTIVE",
  tooManyRequests: "TOO_MANY_REQUESTS",
  passwordChangeRequired: "PASSWORD_CHANGE_REQUIRED",
  conflict: "CONFLICT",
  invalidToken: "INVALID_TOKEN",
  requestBodyTooLarge: "REQUEST_BODY_TOO_LARGE",
  invalidJson: "INVALID_JSON",
  internalServerError: "INTERNAL_SERVER_ERROR",
  notFound: "NOT_FOUND",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
