import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { availabilityService } from "@/modules/availability/availability.service";
import { updateAvailabilitySchema } from "@/modules/availability/availability.schema";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const host = await authService.requireAuthenticatedHost();
    const availability = await availabilityService.getHostConfig(host.userId);
    return ok({ availability });
  } catch (error) {
    return handleApiError(error, "availability.get");
  }
}

export async function PUT(req: NextRequest) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const body = await req.json();
    const input = updateAvailabilitySchema.parse(body);
    const availability = await availabilityService.updateHostConfig(
      host.userId,
      input
    );
    return ok({ availability });
  } catch (error) {
    return handleApiError(error, "availability.update");
  }
}
