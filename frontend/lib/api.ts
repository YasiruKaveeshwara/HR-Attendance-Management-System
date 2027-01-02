export interface ApiErrorDetail {
  field: string;
  code: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  message?: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const getApiBaseUrl = (): string =>
  (
    process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api/v1"
  ).replace(/\/$/, "");

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const apiRequest = async <T>(
  path: string,
  init: RequestInit = {},
): Promise<T> => {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  if (MUTATING_METHODS.has(method)) {
    headers.set("X-CSRF-Token", "1");
  }
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    method,
    headers,
    credentials: "include",
  });

  let payload: ApiSuccessEnvelope<T> | ApiErrorEnvelope | null = null;
  const contentType = response.headers.get("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    payload = (await response.json()) as
      | ApiSuccessEnvelope<T>
      | ApiErrorEnvelope;
  }

  if (!response.ok) {
    if (payload !== null && "error" in payload) {
      throw new ApiError(
        response.status,
        payload.error.code,
        payload.error.message,
        payload.error.details ?? [],
      );
    }
    throw new ApiError(
      response.status,
      "REQUEST_FAILED",
      "The request could not be completed.",
    );
  }

  if (payload === null || payload.success !== true) {
    throw new ApiError(
      response.status,
      "INVALID_API_RESPONSE",
      "The server returned an unexpected response.",
    );
  }

  return payload.data;
};
