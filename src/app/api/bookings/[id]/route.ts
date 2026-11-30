import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { bookingService } from "@/modules/bookings/booking.service";
import { updateBookingActionSchema } from "@/modules/bookings/booking.schema";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const { id } = await context.params;
    const booking = await bookingService.getByIdForHost(id, host.userId);
    return ok({ booking });
  } catch (error) {
    return handleApiError(error, "bookings.get");
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const { id } = await context.params;
    const body = await req.json();
    const input = updateBookingActionSchema.parse(body);
    const booking = await bookingService.manageByHost(id, host.userId, input);
    return ok({ booking });
  } catch (error) {
    return handleApiError(error, "bookings.update");
  }
}
