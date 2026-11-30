import { authService } from "@/modules/auth/auth.service";
import { bookingService } from "@/modules/bookings/booking.service";
import { BookingsManager } from "@/components/dashboard/BookingsManager";

export const dynamic = "force-dynamic";

export default async function DashboardBookingsPage() {
  const host = await authService.requireAuthenticatedHost();
  const bookings = await bookingService.listForHost(host.userId);

  return (
    <BookingsManager
      initialBookings={bookings}
      hostTimeZone={host.timeZone}
    />
  );
}
