import { BookingStatus } from "@prisma/client";
import { DateTime } from "luxon";
import { bookingRepository } from "./booking.repository";
import type {
  CreateBookingInput,
  UpdateBookingActionInput,
} from "./booking.schema";
import type {
  BookingDto,
  DashboardSummaryDto,
  PublicBookingConfirmationDto,
} from "./booking.types";
import { userService } from "@/modules/users/user.service";
import { appointmentTypeRepository } from "@/modules/appointments/appointment-type.repository";
import { availabilityService } from "@/modules/availability/availability.service";
import {
  formatDateInZone,
  formatTimeInZone,
} from "@/shared/utils/timezone";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors/app-error";
import { invalidateAvailabilityCache } from "@/infrastructure/valkey/cache";
import { acquireSlotLock } from "@/infrastructure/valkey/lock";
import {
  getIdempotentResponse,
  saveIdempotentResponse,
} from "@/infrastructure/valkey/idempotency";

function mapBookingToDto(record: {
  id: string;
  hostId: string;
  appointmentTypeId: string;
  guestName: string;
  guestEmail: string;
  guestNotes: string | null;
  guestTimeZone: string;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  appointmentType: {
    title: string;
    color: string;
    location: string;
    durationMinutes: number;
  };
  history?: Array<{
    id: string;
    previousStatus: BookingStatus | null;
    newStatus: BookingStatus;
    changedBy: string;
    note: string | null;
    createdAt: Date;
  }>;
}): BookingDto {
  return {
    id: record.id,
    hostId: record.hostId,
    appointmentTypeId: record.appointmentTypeId,
    appointmentTypeTitle: record.appointmentType.title,
    appointmentTypeColor: record.appointmentType.color,
    appointmentTypeLocation: record.appointmentType.location,
    durationMinutes: record.appointmentType.durationMinutes,
    guestName: record.guestName,
    guestEmail: record.guestEmail,
    guestNotes: record.guestNotes,
    guestTimeZone: record.guestTimeZone,
    startTime: record.startTime.toISOString(),
    endTime: record.endTime.toISOString(),
    status: record.status,
    cancellationReason: record.cancellationReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    history: record.history?.map((h) => ({
      id: h.id,
      previousStatus: h.previousStatus,
      newStatus: h.newStatus,
      changedBy: h.changedBy,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export const bookingService = {
  async createPublicBooking(input: CreateBookingInput): Promise<BookingDto> {
    if (input.idempotencyKey) {
      const cached = await getIdempotentResponse<BookingDto>(
        "booking",
        input.idempotencyKey
      );
      if (cached) {
        return cached;
      }

      const existingInDb = await bookingRepository.findByIdempotencyKey(
        input.idempotencyKey
      );
      if (existingInDb) {
        const dto = mapBookingToDto(existingInDb);
        await saveIdempotentResponse("booking", input.idempotencyKey, dto);
        return dto;
      }
    }

    const host = await userService.getPublicProfileByUsername(input.username);
    const appointmentType = await appointmentTypeRepository.findById(
      input.appointmentTypeId
    );

    if (
      !appointmentType ||
      appointmentType.hostId !== host.userId ||
      !appointmentType.isActive
    ) {
      throw new NotFoundError("Selected appointment type is not available");
    }

    const startTime = new Date(input.startTime);
    if (Number.isNaN(startTime.getTime())) {
      throw new ValidationError("Invalid startTime");
    }

    const endTime = new Date(
      startTime.getTime() + appointmentType.durationMinutes * 60_000
    );

    const hostDate = formatDateInZone(startTime, host.timeZone);
    const hostTime = formatTimeInZone(startTime, host.timeZone);

    // Verify slot is genuinely available according to host's rules & notice window
    const availability = await availabilityService.getAvailableSlotsForPublic({
      username: host.username,
      appointmentTypeId: appointmentType.id,
      date: hostDate,
    });

    const isSlotValid = availability.slots.some(
      (slot) => new Date(slot.startTimeUtc).getTime() === startTime.getTime()
    );
    if (!isSlotValid) {
      throw new ConflictError(
        "The selected time slot is not available for booking."
      );
    }

    const lock = await acquireSlotLock(host.userId, hostDate, hostTime);
    if (!lock.acquired) {
      throw new ConflictError(
        "This slot is currently being booked by another guest. Please try again."
      );
    }

    try {
      const created = await bookingRepository.createBookingWithOutbox({
        hostId: host.userId,
        appointmentTypeId: appointmentType.id,
        guestName: input.guestName,
        guestEmail: input.guestEmail,
        guestNotes: input.guestNotes ?? null,
        guestTimeZone: input.guestTimeZone,
        startTime,
        endTime,
        bufferMinutes: host.bufferMinutes,
        idempotencyKey: input.idempotencyKey,
      });

      await invalidateAvailabilityCache(host.userId, hostDate);

      const dto = mapBookingToDto(created);
      if (input.idempotencyKey) {
        await saveIdempotentResponse("booking", input.idempotencyKey, dto);
      }

      return dto;
    } finally {
      await lock.release();
    }
  },

  async getPublicConfirmation(
    bookingId: string
  ): Promise<PublicBookingConfirmationDto> {
    const booking = await bookingRepository.findByIdWithDetails(bookingId);
    if (!booking || !booking.host.profile) {
      throw new NotFoundError("Booking confirmation not found");
    }

    return {
      id: booking.id,
      hostName: booking.host.profile.fullName,
      hostUsername: booking.host.profile.username,
      hostTimeZone: booking.host.profile.timeZone,
      appointmentTypeTitle: booking.appointmentType.title,
      appointmentTypeLocation: booking.appointmentType.location,
      durationMinutes: booking.appointmentType.durationMinutes,
      guestName: booking.guestName,
      guestEmail: booking.guestEmail,
      guestNotes: booking.guestNotes,
      guestTimeZone: booking.guestTimeZone,
      startTime: booking.startTime.toISOString(),
      endTime: booking.endTime.toISOString(),
      status: booking.status,
    };
  },

  async getDashboardSummary(hostId: string): Promise<DashboardSummaryDto> {
    const stats = await bookingRepository.getDashboardStats(hostId);
    return {
      totalAppointments: stats.total,
      upcomingAppointments: stats.upcoming,
      completedAppointments: stats.completed,
      cancelledAppointments: stats.cancelled,
      recentBookings: stats.recent.map(mapBookingToDto),
    };
  },

  async listForHost(
    hostId: string,
    status?: BookingStatus
  ): Promise<BookingDto[]> {
    const records = await bookingRepository.findManyByHost(hostId, status);
    return records.map(mapBookingToDto);
  },

  async getByIdForHost(bookingId: string, hostId: string): Promise<BookingDto> {
    const booking = await bookingRepository.findByIdWithDetails(bookingId);
    if (!booking) {
      throw new NotFoundError("Booking not found");
    }
    if (booking.hostId !== hostId) {
      throw new ForbiddenError("You cannot access this booking");
    }
    return mapBookingToDto(booking);
  },

  async manageByHost(
    bookingId: string,
    hostId: string,
    input: UpdateBookingActionInput
  ): Promise<BookingDto> {
    const existing = await bookingRepository.findByIdWithDetails(bookingId);
    if (!existing) {
      throw new NotFoundError("Booking not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot modify this booking");
    }

    const hostProfile = existing.host.profile;
    const hostTimeZone = hostProfile?.timeZone ?? "UTC";
    const oldDate = formatDateInZone(existing.startTime, hostTimeZone);

    if (input.action === "confirm") {
      if (existing.status === BookingStatus.CANCELLED) {
        throw new ConflictError("Cannot confirm a cancelled booking");
      }
      const updated = await bookingRepository.updateStatusWithOutbox({
        bookingId,
        hostId,
        previousStatus: existing.status,
        newStatus: BookingStatus.CONFIRMED,
        changedBy: `host:${hostId}`,
        note: input.reason ?? "Confirmed by host",
      });
      await invalidateAvailabilityCache(hostId, oldDate);
      return mapBookingToDto(updated);
    }

    if (input.action === "complete") {
      if (existing.status === BookingStatus.CANCELLED) {
        throw new ConflictError("Cannot complete a cancelled booking");
      }
      const updated = await bookingRepository.updateStatusWithOutbox({
        bookingId,
        hostId,
        previousStatus: existing.status,
        newStatus: BookingStatus.COMPLETED,
        changedBy: `host:${hostId}`,
        note: input.reason ?? "Marked as completed by host",
      });
      return mapBookingToDto(updated);
    }

    if (input.action === "cancel") {
      if (existing.status === BookingStatus.CANCELLED) {
        return mapBookingToDto(existing);
      }
      const updated = await bookingRepository.updateStatusWithOutbox({
        bookingId,
        hostId,
        previousStatus: existing.status,
        newStatus: BookingStatus.CANCELLED,
        changedBy: `host:${hostId}`,
        note: input.reason ?? "Cancelled by host",
        cancellationReason: input.reason ?? "Cancelled by host",
        emitCancelledEvent: true,
      });
      await invalidateAvailabilityCache(hostId, oldDate);
      return mapBookingToDto(updated);
    }

    // Reschedule
    if (existing.status === BookingStatus.CANCELLED) {
      throw new ConflictError("Cannot reschedule a cancelled booking");
    }

    const newStart = new Date(input.newStartTime!);
    if (Number.isNaN(newStart.getTime())) {
      throw new ValidationError("Invalid newStartTime");
    }
    const newEnd = new Date(
      newStart.getTime() + existing.appointmentType.durationMinutes * 60_000
    );
    const newDate = formatDateInZone(newStart, hostTimeZone);

    const updated = await bookingRepository.rescheduleBooking({
      bookingId,
      hostId,
      newStartTime: newStart,
      newEndTime: newEnd,
      bufferMinutes: hostProfile?.bufferMinutes ?? 0,
      changedBy: `host:${hostId}`,
      note:
        input.reason ??
        `Rescheduled to ${DateTime.fromJSDate(newStart, { zone: "utc" })
          .setZone(hostTimeZone)
          .toFormat("yyyy-MM-dd HH:mm")} (${hostTimeZone})`,
    });

    await invalidateAvailabilityCache(hostId, oldDate);
    if (newDate !== oldDate) {
      await invalidateAvailabilityCache(hostId, newDate);
    }

    return mapBookingToDto(updated);
  },
};
