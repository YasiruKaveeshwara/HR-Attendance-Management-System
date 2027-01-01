import type {
  ParamsDictionary,
  RequestHandler,
} from "express-serve-static-core";
import type { ParsedQs } from "qs";
import { ZodError, type ZodIssue, z } from "zod";

type RequestSchema = z.ZodType;

export interface RequestValidationSchemas {
  params?: RequestSchema;
  query?: RequestSchema;
  body?: RequestSchema;
}

type SchemaOutput<T> = T extends z.ZodType ? z.output<T> : undefined;

export interface ValidatedRequest<S extends RequestValidationSchemas> {
  params: SchemaOutput<S["params"]>;
  query: SchemaOutput<S["query"]>;
  body: SchemaOutput<S["body"]>;
}

export interface ValidatedRequestLocals<S extends RequestValidationSchemas> {
  validated: ValidatedRequest<S>;
}

const parseSchema = async (
  source: keyof ValidatedRequest<RequestValidationSchemas>,
  schema: RequestSchema | undefined,
  input: unknown,
  issues: ZodIssue[],
): Promise<unknown> => {
  if (schema === undefined) {
    return undefined;
  }

  const result = await schema.safeParseAsync(input);
  if (result.success) {
    return result.data;
  }

  // Prefix issue paths so clients can distinguish fields from different request parts.
  issues.push(
    ...result.error.issues.map((issue) => ({
      ...issue,
      path: [source, ...issue.path],
    })),
  );
  return undefined;
};

export const validateRequest = <S extends RequestValidationSchemas>(
  schemas: S,
): RequestHandler<
  ParamsDictionary,
  unknown,
  unknown,
  ParsedQs,
  ValidatedRequestLocals<S>
> => async (request, response, next) => {
  try {
    // Keep parsed values separate from Express inputs so downstream handlers use validated output.
    const issues: ZodIssue[] = [];
    const validated = {
      params: await parseSchema("params", schemas.params, request.params, issues),
      query: await parseSchema("query", schemas.query, request.query, issues),
      body: await parseSchema("body", schemas.body, request.body, issues),
    } as ValidatedRequest<S>;

    if (issues.length > 0) {
      next(new ZodError(issues));
      return;
    }

    response.locals.validated = validated;
    next();
  } catch (error) {
    next(error);
  }
};
