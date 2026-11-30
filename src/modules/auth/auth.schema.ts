import { z } from "zod";
import {
  emailSchema,
  sanitizeText,
  timeZoneSchema,
  usernameSchema,
} from "@/shared/validation/common";

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80)
    .transform(sanitizeText),
  email: emailSchema,
  username: usernameSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  timeZone: timeZoneSchema.default("UTC"),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
