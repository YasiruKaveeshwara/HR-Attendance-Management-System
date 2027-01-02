import { z } from "zod";

export const createEmployeeSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .regex(/^\+?[0-9 ()-]+$/, "must contain a valid phone number")
      .optional(),
    department: z.string().trim().min(1).max(100),
    designation: z.string().trim().min(1).max(100),
  })
  .strict();

export type CreateEmployeeInput = z.output<typeof createEmployeeSchema>;

export const listEmployeesSchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    status: z.enum(["active", "inactive", "all"]).optional().default("all"),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  })
  .strict();

export type ListEmployeesInput = z.output<typeof listEmployeesSchema>;

export const employeeProfileParamsSchema = z
  .object({
    employeeId: z
      .string()
      .regex(/^[a-fA-F0-9]{24}$/, "must be a valid MongoDB ObjectId"),
  })
  .strict();

export type EmployeeProfileParams = z.output<
  typeof employeeProfileParamsSchema
>;

export const updateEmployeeSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    phone: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .regex(/^\+?[0-9 ()-]+$/, "must contain a valid phone number")
      .optional(),
    department: z.string().trim().min(1).max(100).optional(),
    designation: z.string().trim().min(1).max(100).optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "at least one editable field is required",
  );

export type UpdateEmployeeInput = z.output<typeof updateEmployeeSchema>;
