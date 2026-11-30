import { z } from "zod";
import {
  dateStringSchema,
  sanitizeText,
  timeStringSchema,
  timeZoneSchema,
} from "@/shared/validation/common";
import { timeToMinutes } from "@/shared/utils/timezone";

export const availabilityRuleInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isEnabled: z.boolean(),
    startTime: timeStringSchema,
    endTime: timeStringSchema,
  })
  .refine(
    (val) => !val.isEnabled || timeToMinutes(val.endTime) > timeToMinutes(val.startTime),
    {
      message: "End time must be after start time for enabled days",
      path: ["endTime"],
    }
  );

export const availabilityBreakInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: timeStringSchema,
    endTime: timeStringSchema,
    label: z
      .string()
      .trim()
      .max(80)
      .nullable()
      .optional()
      .transform((v) => (v ? sanitizeText(v) : null)),
  })
  .refine((val) => timeToMinutes(val.endTime) > timeToMinutes(val.startTime), {
    message: "Break end time must be after break start time",
    path: ["endTime"],
  });

export const updateAvailabilitySchema = z.object({
  timeZone: timeZoneSchema,
  bufferMinutes: z.coerce.number().int().min(0).max(120),
  minNoticeMinutes: z.coerce.number().int().min(0).max(10080),
  maxAdvanceDays: z.coerce.number().int().min(1).max(365),
  rules: z.array(availabilityRuleInputSchema).min(1).max(7),
  breaks: z.array(availabilityBreakInputSchema).max(35),
});

export const addUnavailableDateSchema = z.object({
  date: dateStringSchema,
  reason: z
    .string()
    .trim()
    .max(150)
    .nullable()
    .optional()
    .transform((v) => (v ? sanitizeText(v) : null)),
});

export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
export type AddUnavailableDateInput = z.infer<typeof addUnavailableDateSchema>;
