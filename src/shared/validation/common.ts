import { z } from "zod";
import { isValidTimeZone } from "@/shared/utils/timezone";

export const emailSchema = z
  .string()
  .trim()
  .email("Please enter a valid email address")
  .transform((val) => val.toLowerCase());

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(40, "Username must be at most 40 characters")
  .regex(
    /^[a-z0-9-]+$/,
    "Username can only contain lowercase letters, numbers, and hyphens"
  )
  .transform((val) => val.toLowerCase());

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:mm 24-hour format");

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const timeZoneSchema = z
  .string()
  .trim()
  .refine(isValidTimeZone, "Invalid IANA timezone");

export function sanitizeText(input: string): string {
  return input.replace(/[<>]/g, "").trim();
}
