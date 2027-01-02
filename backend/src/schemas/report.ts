import { z } from "zod";

const isValidMonth = (month: string): boolean => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (match === null) {
    return false;
  }
  return Number(match[1]) >= 1;
};

export const monthlyReportQuerySchema = z
  .object({
    employeeId: z
      .string()
      .regex(/^[a-fA-F0-9]{24}$/, "must be a valid MongoDB ObjectId"),
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "must use YYYY-MM")
      .refine(isValidMonth, "must be a valid month"),
  })
  .strict();

export type MonthlyReportQuery = z.output<typeof monthlyReportQuerySchema>;
