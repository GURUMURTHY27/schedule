import type { NextRequest } from "next/server";
import { z } from "zod";
import { availabilityService } from "@/modules/availability/availability.service";
import { handleApiError, ok } from "@/shared/utils/api-response";
import { checkRateLimit } from "@/infrastructure/valkey/rate-limit";
import { getClientIp } from "@/shared/utils/request-ip";
import { dateStringSchema, usernameSchema } from "@/shared/validation/common";

const slotsQuerySchema = z.object({
  username: usernameSchema,
  appointmentTypeId: z.string().uuid("Invalid appointmentTypeId"),
  date: dateStringSchema,
});

export async function GET(req: NextRequest) {
  try {
    await checkRateLimit("availability-slots", getClientIp(req), 90, 60);

    const { searchParams } = new URL(req.url);
    const params = slotsQuerySchema.parse({
      username: searchParams.get("username"),
      appointmentTypeId: searchParams.get("appointmentTypeId"),
      date: searchParams.get("date"),
    });

    const availability = await availabilityService.getAvailableSlotsForPublic(
      params
    );
    return ok(availability);
  } catch (error) {
    return handleApiError(error, "availability.slots");
  }
}
