import type { NextRequest } from "next/server";
import { BookingStatus } from "@prisma/client";
import { authService } from "@/modules/auth/auth.service";
import { bookingService } from "@/modules/bookings/booking.service";
import { createBookingSchema } from "@/modules/bookings/booking.schema";
import { created, handleApiError, ok } from "@/shared/utils/api-response";
import { checkRateLimit } from "@/infrastructure/valkey/rate-limit";
import { getClientIp } from "@/shared/utils/request-ip";
import { ValidationError } from "@/shared/errors/app-error";

export async function GET(req: NextRequest) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const { searchParams } = new URL(req.url);
    const rawStatus = searchParams.get("status");

    let statusFilter: BookingStatus | undefined;
    if (rawStatus && rawStatus !== "ALL") {
      if (
        !Object.values(BookingStatus).includes(rawStatus as BookingStatus)
      ) {
        throw new ValidationError("Invalid booking status filter");
      }
      statusFilter = rawStatus as BookingStatus;
    }

    const bookings = await bookingService.listForHost(host.userId, statusFilter);
    return ok({ bookings });
  } catch (error) {
    return handleApiError(error, "bookings.list");
  }
}

export async function POST(req: NextRequest) {
  try {
    await checkRateLimit("public-booking", getClientIp(req), 20, 60);

    const body = await req.json();
    const headerIdempotencyKey =
      req.headers.get("idempotency-key")?.trim() || undefined;

    const input = createBookingSchema.parse({
      ...body,
      idempotencyKey: body?.idempotencyKey ?? headerIdempotencyKey,
    });

    const booking = await bookingService.createPublicBooking(input);
    return created({ booking });
  } catch (error) {
    return handleApiError(error, "bookings.create");
  }
}
