// Bound JSON parsing memory use before application-specific validation runs.
export const JSON_BODY_LIMIT = "100kb";
export const CORS_ALLOWED_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
] as const;
export const CORS_ALLOWED_HEADERS = ["Content-Type", "X-CSRF-Token"] as const;
export const CORS_PREFLIGHT_MAX_AGE_SECONDS = 600;
// Keep field-error responses bounded even when a request has many invalid fields.
export const MAX_ERROR_DETAILS = 20;
