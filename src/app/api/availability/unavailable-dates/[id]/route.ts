import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { availabilityService } from "@/modules/availability/availability.service";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const { id } = await context.params;
    await availabilityService.removeUnavailableDate(host.userId, id);
    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error, "availability.unavailableDates.delete");
  }
}
