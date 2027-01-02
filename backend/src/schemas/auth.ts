import { z } from "zod";

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z
      .string()
      .min(1)
      .refine(
        (password) => Buffer.byteLength(password, "utf8") <= 72,
        "must not exceed bcrypt's 72-byte input limit",
      ),
  })
  .strict();

export type LoginInput = z.output<typeof loginSchema>;
