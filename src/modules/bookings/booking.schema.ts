import { z } from "zod";
import {
  emailSchema,
  sanitizeText,
  timeZoneSchema,
  usernameSchema,
} from "@/shared/validation/common";

export const createBookingSchema = z.object({
  username: usernameSchema,
  appointmentTypeId: z.string().uuid("Invalid appointment type ID"),
  startTime: z.string().datetime("Start time must be a valid ISO timestamp"),
  guestName: z
    .string()
    .trim()
    .min(2, "Your name must be at least 2 characters")
    .max(100)
    .transform(sanitizeText),
  guestEmail: emailSchema,
  guestNotes: z
    .string()
    .trim()
    .max(1000, "Notes must be at most 1000 characters")
    .nullable()
    .optional()
    .transform((v) => (v ? sanitizeText(v) : null)),
  guestTimeZone: timeZoneSchema.default("UTC"),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const updateBookingActionSchema = z
  .object({
    action: z.enum(["confirm", "cancel", "complete", "reschedule"]),
    reason: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v ? sanitizeText(v) : null)),
    newStartTime: z
      .string()
      .datetime("New start time must be a valid ISO timestamp")
      .optional(),
  })
  .refine(
    (data) => data.action !== "reschedule" || Boolean(data.newStartTime),
    {
      message: "newStartTime is required when rescheduling",
      path: ["newStartTime"],
    }
  );

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateBookingActionInput = z.infer<
  typeof updateBookingActionSchema
>;
