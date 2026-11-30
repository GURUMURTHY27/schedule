import { NotificationStatus } from "@prisma/client";
import { prisma } from "@/infrastructure/postgres/client";

export const notificationRepository = {
  async findByEventId(eventId: string) {
    return prisma.notificationLog.findUnique({
      where: { eventId },
    });
  },

  async getBookingContext(bookingId: string) {
    return prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        appointmentType: true,
        host: { include: { profile: true } },
      },
    });
  },

  async upsertPendingLog(params: {
    eventId: string;
    eventType: string;
    bookingId: string;
    recipientEmail: string;
    subject: string;
    bodyPreview: string;
  }) {
    return prisma.notificationLog.upsert({
      where: { eventId: params.eventId },
      update: {
        attempts: { increment: 1 },
      },
      create: {
        eventId: params.eventId,
        eventType: params.eventType,
        bookingId: params.bookingId,
        recipientEmail: params.recipientEmail,
        channel: "EMAIL",
        status: NotificationStatus.PENDING,
        subject: params.subject,
        bodyPreview: params.bodyPreview,
        attempts: 1,
      },
    });
  },

  async markSent(id: string) {
    return prisma.notificationLog.update({
      where: { id },
      data: {
        status: NotificationStatus.SENT,
        sentAt: new Date(),
        errorMessage: null,
      },
    });
  },

  async markFailed(id: string, errorMessage: string) {
    return prisma.notificationLog.update({
      where: { id },
      data: {
        status: NotificationStatus.FAILED,
        errorMessage,
      },
    });
  },
};
