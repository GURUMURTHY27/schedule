import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { availabilityService } from "@/modules/availability/availability.service";
import { addUnavailableDateSchema } from "@/modules/availability/availability.schema";
import { created, handleApiError } from "@/shared/utils/api-response";

export async function POST(req: NextRequest) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const body = await req.json();
    const input = addUnavailableDateSchema.parse(body);
    const unavailableDate = await availabilityService.addUnavailableDate(
      host.userId,
      input
    );
    return created({ unavailableDate });
  } catch (error) {
    return handleApiError(error, "availability.unavailableDates.create");
  }
}
