import { randomUUID } from "crypto";
import { BookingStatus, OutboxStatus, Prisma } from "@prisma/client";
import { prisma } from "@/infrastructure/postgres/client";
import {
  APPOINTMENT_CANCELLED_EVENT_TYPE,
  APPOINTMENT_CANCELLED_TOPIC,
  APPOINTMENT_CREATED_EVENT_TYPE,
  APPOINTMENT_CREATED_TOPIC,
  buildAppointmentCancelledEvent,
  buildAppointmentCreatedEvent,
} from "@/events/contracts";
import { ConflictError } from "@/shared/errors/app-error";

export const bookingRepository = {
  async findByIdempotencyKey(idempotencyKey: string) {
    return prisma.booking.findUnique({
      where: { idempotencyKey },
      include: { appointmentType: true, history: { orderBy: { createdAt: "desc" } } },
    });
  },

  async findByIdWithDetails(id: string) {
    return prisma.booking.findUnique({
      where: { id },
      include: {
        appointmentType: true,
        host: { include: { profile: true } },
        history: { orderBy: { createdAt: "desc" } },
      },
    });
  },

  async findManyByHost(hostId: string, status?: BookingStatus) {
    return prisma.booking.findMany({
      where: {
        hostId,
        ...(status ? { status } : {}),
      },
      include: {
        appointmentType: true,
        history: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { startTime: "desc" },
    });
  },

  async getDashboardStats(hostId: string) {
    const now = new Date();
    const [total, upcoming, completed, cancelled, recent] = await Promise.all([
      prisma.booking.count({ where: { hostId } }),
      prisma.booking.count({
        where: {
          hostId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING] },
          startTime: { gte: now },
        },
      }),
      prisma.booking.count({
        where: { hostId, status: BookingStatus.COMPLETED },
      }),
      prisma.booking.count({
        where: { hostId, status: BookingStatus.CANCELLED },
      }),
      prisma.booking.findMany({
        where: { hostId },
        include: { appointmentType: true },
        orderBy: { createdAt: "desc" },
        take: 6,
      }),
    ]);

    return { total, upcoming, completed, cancelled, recent };
  },

  async createBookingWithOutbox(params: {
    hostId: string;
    appointmentTypeId: string;
    guestName: string;
    guestEmail: string;
    guestNotes: string | null;
    guestTimeZone: string;
    startTime: Date;
    endTime: Date;
    bufferMinutes: number;
    idempotencyKey?: string;
  }) {
    return prisma.$transaction(
      async (tx) => {
        // PostgreSQL transaction-scoped advisory lock per host serializes concurrent bookings
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${params.hostId}))`;

        if (params.idempotencyKey) {
          const existingByKey = await tx.booking.findUnique({
            where: { idempotencyKey: params.idempotencyKey },
            include: { appointmentType: true, history: true },
          });
          if (existingByKey) {
            return existingByKey;
          }
        }

        const bufferMs = params.bufferMinutes * 60_000;
        const bufferedStart = new Date(params.startTime.getTime() - bufferMs);
        const bufferedEnd = new Date(params.endTime.getTime() + bufferMs);

        const overlapping = await tx.booking.findFirst({
          where: {
            hostId: params.hostId,
            status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
            startTime: { lt: bufferedEnd },
            endTime: { gt: bufferedStart },
          },
          select: { id: true },
        });

        if (overlapping) {
          throw new ConflictError(
            "This time slot is no longer available. Please choose another time."
          );
        }

        const booking = await tx.booking.create({
          data: {
            hostId: params.hostId,
            appointmentTypeId: params.appointmentTypeId,
            guestName: params.guestName,
            guestEmail: params.guestEmail,
            guestNotes: params.guestNotes,
            guestTimeZone: params.guestTimeZone,
            startTime: params.startTime,
            endTime: params.endTime,
            status: BookingStatus.CONFIRMED,
            idempotencyKey: params.idempotencyKey ?? null,
            history: {
              create: {
                previousStatus: null,
                newStatus: BookingStatus.CONFIRMED,
                changedBy: "guest",
                note: "Booking created via public scheduling link",
              },
            },
          },
          include: {
            appointmentType: true,
            history: { orderBy: { createdAt: "desc" } },
          },
        });

        const eventId = randomUUID();
        const eventPayload = buildAppointmentCreatedEvent({
          eventId,
          bookingId: booking.id,
          hostId: booking.hostId,
          guestEmail: booking.guestEmail,
          appointmentTypeId: booking.appointmentTypeId,
          startTime: booking.startTime,
          endTime: booking.endTime,
        });

        await tx.outboxEvent.create({
          data: {
            aggregateType: "booking",
            aggregateId: booking.id,
            eventType: APPOINTMENT_CREATED_EVENT_TYPE,
            topic: APPOINTMENT_CREATED_TOPIC,
            payload: eventPayload as unknown as Prisma.InputJsonValue,
            status: OutboxStatus.PENDING,
          },
        });

        return booking;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      }
    );
  },

  async updateStatusWithOutbox(params: {
    bookingId: string;
    hostId: string;
    previousStatus: BookingStatus;
    newStatus: BookingStatus;
    changedBy: string;
    note: string;
    cancellationReason?: string | null;
    emitCancelledEvent?: boolean;
  }) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.booking.update({
        where: { id: params.bookingId },
        data: {
          status: params.newStatus,
          ...(params.cancellationReason !== undefined
            ? { cancellationReason: params.cancellationReason }
            : {}),
        },
        include: {
          appointmentType: true,
          history: { orderBy: { createdAt: "desc" } },
        },
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: updated.id,
          previousStatus: params.previousStatus,
          newStatus: params.newStatus,
          changedBy: params.changedBy,
          note: params.note,
        },
      });

      if (params.emitCancelledEvent) {
        const eventId = randomUUID();
        const eventPayload = buildAppointmentCancelledEvent({
          eventId,
          bookingId: updated.id,
          hostId: updated.hostId,
          guestEmail: updated.guestEmail,
          appointmentTypeId: updated.appointmentTypeId,
          startTime: updated.startTime,
          endTime: updated.endTime,
          cancelledBy: "host",
          reason: params.cancellationReason ?? null,
        });

        await tx.outboxEvent.create({
          data: {
            aggregateType: "booking",
            aggregateId: updated.id,
            eventType: APPOINTMENT_CANCELLED_EVENT_TYPE,
            topic: APPOINTMENT_CANCELLED_TOPIC,
            payload: eventPayload as unknown as Prisma.InputJsonValue,
            status: OutboxStatus.PENDING,
          },
        });
      }

      return tx.booking.findUniqueOrThrow({
        where: { id: updated.id },
        include: {
          appointmentType: true,
          history: { orderBy: { createdAt: "desc" } },
        },
      });
    });
  },

  async rescheduleBooking(params: {
    bookingId: string;
    hostId: string;
    newStartTime: Date;
    newEndTime: Date;
    bufferMinutes: number;
    changedBy: string;
    note: string;
  }) {
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${params.hostId}))`;

      const bufferMs = params.bufferMinutes * 60_000;
      const bufferedStart = new Date(params.newStartTime.getTime() - bufferMs);
      const bufferedEnd = new Date(params.newEndTime.getTime() + bufferMs);

      const overlapping = await tx.booking.findFirst({
        where: {
          hostId: params.hostId,
          id: { not: params.bookingId },
          status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
          startTime: { lt: bufferedEnd },
          endTime: { gt: bufferedStart },
        },
        select: { id: true },
      });

      if (overlapping) {
        throw new ConflictError(
          "The requested reschedule time overlaps with another booking."
        );
      }

      const current = await tx.booking.findUniqueOrThrow({
        where: { id: params.bookingId },
      });

      await tx.booking.update({
        where: { id: params.bookingId },
        data: {
          startTime: params.newStartTime,
          endTime: params.newEndTime,
          status: BookingStatus.CONFIRMED,
        },
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: params.bookingId,
          previousStatus: current.status,
          newStatus: BookingStatus.CONFIRMED,
          changedBy: params.changedBy,
          note: params.note,
        },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: params.bookingId },
        include: {
          appointmentType: true,
          history: { orderBy: { createdAt: "desc" } },
        },
      });
    });
  },
};
