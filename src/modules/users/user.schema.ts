import { z } from "zod";
import {
  sanitizeText,
  timeZoneSchema,
  usernameSchema,
} from "@/shared/validation/common";

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80)
    .transform(sanitizeText),
  username: usernameSchema,
  profileImage: z
    .string()
    .trim()
    .url("Profile image must be a valid URL")
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  bio: z
    .string()
    .trim()
    .max(500, "Bio must be at most 500 characters")
    .nullable()
    .optional()
    .transform((v) => (v ? sanitizeText(v) : null)),
  timeZone: timeZoneSchema,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
