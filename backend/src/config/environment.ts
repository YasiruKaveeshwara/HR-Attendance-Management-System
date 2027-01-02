import { z } from "zod";

const isMongoDbUri = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "mongodb:" || url.protocol === "mongodb+srv:") &&
      url.hostname.length > 0
    );
  } catch {
    return false;
  }
};

const isHttpOrigin = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === value &&
      url.username.length === 0 &&
      url.password.length === 0
    );
  } catch {
    return false;
  }
};

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    API_PREFIX: z
      .string()
      .trim()
      .regex(/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/, "must be a valid absolute API path")
      .default("/api/v1"),
    MONGODB_URI: z
      .string()
      .trim()
      .refine(isMongoDbUri, "must be a valid mongodb:// or mongodb+srv:// URI"),
    JWT_SECRET: z
      .string()
      .min(32, "must contain at least 32 characters")
      .refine((value) => value.trim() === value, "must not have surrounding whitespace"),
    JWT_ISSUER: z.string().trim().min(1),
    JWT_AUDIENCE: z.string().trim().min(1),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^[1-9]\d*(s|m|h|d)$/, "must use a positive duration such as 8h"),
    FRONTEND_ORIGIN: z
      .string()
      .trim()
      .refine(isHttpOrigin, "must be an HTTP(S) origin without a path"),
    APP_TIME_ZONE: z.string().refine(isTimeZone, "must be a valid IANA timezone"),
    COOKIE_NAME: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/, "may contain only letters, numbers, underscores, and hyphens"),
    COOKIE_SECURE: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(16).default(12),
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(86400000).default(900000),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(1000).default(10),
    SEED_ADMIN_NAME: z.string().trim().min(1).optional(),
    SEED_ADMIN_EMAIL: z.string().trim().email().transform((value) => value.toLowerCase()).optional(),
    SEED_ADMIN_PASSWORD: z
      .string()
      .min(12, "must contain at least 12 characters")
      .refine(
        (value) => Buffer.byteLength(value, "utf8") <= 72,
        "must not exceed bcrypt's 72-byte input limit",
      )
      .optional(),
  })
  .superRefine((environment, context) => {
    const seedValues = [
      environment.SEED_ADMIN_NAME,
      environment.SEED_ADMIN_EMAIL,
      environment.SEED_ADMIN_PASSWORD,
    ];

    if (seedValues.some((value) => value !== undefined)) {
      const seedFields = ["SEED_ADMIN_NAME", "SEED_ADMIN_EMAIL", "SEED_ADMIN_PASSWORD"] as const;
      seedFields.forEach((field, index) => {
        if (seedValues[index] === undefined) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: "is required when administrator seed credentials are configured",
          });
        }
      });
    }

    if (environment.NODE_ENV === "production") {
      if (!environment.COOKIE_SECURE) {
        context.addIssue({
          code: "custom",
          path: ["COOKIE_SECURE"],
          message: "must be true in production",
        });
      }

      if (!environment.FRONTEND_ORIGIN.startsWith("https://")) {
        context.addIssue({
          code: "custom",
          path: ["FRONTEND_ORIGIN"],
          message: "must use HTTPS in production",
        });
      }

      if (environment.JWT_SECRET.startsWith("replace-with-")) {
        context.addIssue({
          code: "custom",
          path: ["JWT_SECRET"],
          message: "must be replaced with a randomly generated production secret",
        });
      }

      if (environment.SEED_ADMIN_PASSWORD?.startsWith("replace-with-")) {
        context.addIssue({
          code: "custom",
          path: ["SEED_ADMIN_PASSWORD"],
          message: "must be replaced with a private production password",
        });
      }
    }
  })
  .transform((environment) => ({
    nodeEnv: environment.NODE_ENV,
    port: environment.PORT,
    apiPrefix: environment.API_PREFIX,
    mongodbUri: environment.MONGODB_URI,
    jwtSecret: environment.JWT_SECRET,
    jwtIssuer: environment.JWT_ISSUER,
    jwtAudience: environment.JWT_AUDIENCE,
    jwtExpiresIn: environment.JWT_EXPIRES_IN,
    frontendOrigin: environment.FRONTEND_ORIGIN,
    appTimeZone: environment.APP_TIME_ZONE,
    cookieName: environment.COOKIE_NAME,
    cookieSecure: environment.COOKIE_SECURE,
    cookieSameSite: environment.COOKIE_SAME_SITE,
    bcryptRounds: environment.BCRYPT_ROUNDS,
    loginRateLimitWindowMs: environment.LOGIN_RATE_LIMIT_WINDOW_MS,
    loginRateLimitMax: environment.LOGIN_RATE_LIMIT_MAX,
    seedAdminName: environment.SEED_ADMIN_NAME,
    seedAdminEmail: environment.SEED_ADMIN_EMAIL,
    seedAdminPassword: environment.SEED_ADMIN_PASSWORD,
  }));

export type Environment = z.infer<typeof environmentSchema>;

export class EnvironmentConfigurationError extends Error {
  constructor(issues: string) {
    super(`Invalid backend environment configuration: ${issues}`);
    this.name = "EnvironmentConfigurationError";
  }
}

export const parseEnvironment = (source: NodeJS.ProcessEnv = process.env): Environment => {
  const result = environmentSchema.safeParse(source);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
      .join("; ");

    throw new EnvironmentConfigurationError(issues);
  }

  return result.data;
};

let cachedEnvironment: Environment | undefined;

export const getEnvironment = (): Environment => {
  if (cachedEnvironment === undefined) {
    cachedEnvironment = parseEnvironment();
  }

  return cachedEnvironment;
};
