import { authService } from "@/modules/auth/auth.service";
import { bookingService } from "@/modules/bookings/booking.service";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const host = await authService.requireAuthenticatedHost();
    const summary = await bookingService.getDashboardSummary(host.userId);
    return ok({ summary });
  } catch (error) {
    return handleApiError(error, "dashboard.get");
  }
}
