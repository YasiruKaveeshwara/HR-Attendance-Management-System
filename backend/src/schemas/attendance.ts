import { z } from "zod";

export const checkInSchema = z.object({}).strict();

export type CheckInInput = z.output<typeof checkInSchema>;
