import { z } from "zod";
import { sanitizeText } from "@/shared/validation/common";

export const createAppointmentTypeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(100)
    .transform(sanitizeText),
  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v ? sanitizeText(v) : null)),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(5, "Duration must be at least 5 minutes")
    .max(480, "Duration must be at most 480 minutes"),
  location: z
    .string()
    .trim()
    .min(2, "Meeting location or link is required")
    .max(200)
    .transform(sanitizeText),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a valid hex code")
    .default("#2563eb"),
  isActive: z.boolean().optional().default(true),
});

export const updateAppointmentTypeSchema = createAppointmentTypeSchema.partial();

export type CreateAppointmentTypeInput = z.infer<
  typeof createAppointmentTypeSchema
>;
export type UpdateAppointmentTypeInput = z.infer<
  typeof updateAppointmentTypeSchema
>;
