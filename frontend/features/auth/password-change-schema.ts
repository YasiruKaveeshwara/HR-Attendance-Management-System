import { z } from "zod";

const passwordValue = z
  .string()
  .min(12, "Use at least 12 characters.")
  .refine(
    (password) => new TextEncoder().encode(password).length <= 72,
    "Password must not exceed 72 UTF-8 bytes.",
  );

export const passwordChangeFormSchema = z
  .object({
    currentPassword: passwordValue,
    newPassword: passwordValue,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .superRefine((values, context) => {
    if (values.newPassword !== values.confirmPassword) {
      context.addIssue({
        code: "custom",
        message: "The new passwords do not match.",
        path: ["confirmPassword"],
      });
    }
  });

export type PasswordChangeFormValues = z.input<typeof passwordChangeFormSchema>;
export type PasswordChangePayload = z.output<typeof passwordChangeFormSchema>;
