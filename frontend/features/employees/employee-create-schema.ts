import { z } from "zod";

const optionalPhone = z
  .string()
  .trim()
  .refine((phone) => phone.length === 0 || phone.length <= 32, {
    message: "Phone number must be 32 characters or fewer.",
  })
  .refine((phone) => phone.length === 0 || /^\+?[0-9 ()-]+$/.test(phone), {
    message: "Enter a valid phone number.",
  })
  .transform((phone) => (phone.length === 0 ? undefined : phone));

export const employeeCreateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Enter the employee's full name.")
    .max(120, "Name must be 120 characters or fewer."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid work email address.")
    .max(254, "Email address must be 254 characters or fewer."),
  phone: optionalPhone,
  department: z
    .string()
    .trim()
    .min(1, "Enter a department.")
    .max(100, "Department must be 100 characters or fewer."),
  designation: z
    .string()
    .trim()
    .min(1, "Enter a designation.")
    .max(100, "Designation must be 100 characters or fewer."),
});

export type EmployeeCreateFormValues = z.input<typeof employeeCreateSchema>;
export type EmployeeCreatePayload = z.output<typeof employeeCreateSchema>;
