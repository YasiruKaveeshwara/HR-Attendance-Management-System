import jwt, {
  type JwtPayload,
  type SignOptions,
  type VerifyOptions,
} from "jsonwebtoken";
import type { UserRole } from "../models/user.js";

export interface AuthTokenClaims extends JwtPayload {
  sub: string;
  role: UserRole;
}

export interface AuthTokenOptions {
  secret: string;
  issuer: string;
  audience: string;
  expiresIn: string;
}

export class AuthTokenError extends Error {
  constructor() {
    super("Authentication token is invalid or expired.");
    this.name = "AuthTokenError";
  }
}

const parseDurationSeconds = (duration: string): number => {
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(duration);
  if (!match) {
    throw new AuthTokenError();
  }

  const value = Number(match[1]);
  // Duration units are explicit to avoid locale or library-specific parsing.
  let multiplier: number;
  switch (match[2]) {
    case "s":
      multiplier = 1;
      break;
    case "m":
      multiplier = 60;
      break;
    case "h":
      multiplier = 60 * 60;
      break;
    case "d":
      multiplier = 24 * 60 * 60;
      break;
    default:
      throw new AuthTokenError();
  }

  return value * multiplier;
};

export const getAuthTokenLifetimeSeconds = (duration: string): number =>
  parseDurationSeconds(duration);

export const signAuthToken = (
  subject: string,
  role: UserRole,
  options: AuthTokenOptions,
): string => {
  const signOptions: SignOptions = {
    algorithm: "HS256",
    issuer: options.issuer,
    audience: options.audience,
    subject,
    expiresIn: parseDurationSeconds(options.expiresIn),
  };

  return jwt.sign({ role }, options.secret, signOptions);
};

export const verifyAuthToken = (
  token: string,
  options: AuthTokenOptions,
): AuthTokenClaims => {
  const verifyOptions: VerifyOptions = {
    algorithms: ["HS256"],
    issuer: options.issuer,
    audience: options.audience,
  };

  try {
    const payload = jwt.verify(token, options.secret, verifyOptions);
    const claims =
      typeof payload === "object" && payload !== null
        ? (payload as JwtPayload & { role?: unknown })
        : undefined;
    if (
      claims === undefined ||
      typeof claims.sub !== "string" ||
      (claims.role !== "ADMIN" && claims.role !== "EMPLOYEE")
    ) {
      throw new AuthTokenError();
    }

    return claims as AuthTokenClaims;
  } catch {
    throw new AuthTokenError();
  }
};
