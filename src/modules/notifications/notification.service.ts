import { NotificationStatus } from "@prisma/client";
import { DateTime } from "luxon";
import type {
  AppointmentCancelledEvent,
  AppointmentCreatedEvent,
} from "@/events/contracts";
import { notificationRepository } from "./notification.repository";
import { sendNotificationEmail } from "./notification.mailer";
import { logger } from "@/shared/logger/logger";

function formatEventWindow(startIso: string, endIso: string, zone: string): string {
  const start = DateTime.fromISO(startIso, { zone: "utc" }).setZone(zone);
  const end = DateTime.fromISO(endIso, { zone: "utc" }).setZone(zone);
  return `${start.toFormat("cccc, LLLL d, yyyy 'at' HH:mm")} - ${end.toFormat("HH:mm")} (${zone})`;
}

export const notificationService = {
  async processAppointmentCreated(event: AppointmentCreatedEvent): Promise<void> {
    const existing = await notificationRepository.findByEventId(event.eventId);
    if (existing && existing.status === NotificationStatus.SENT) {
      logger.info("Skipping duplicate appointment.created event", {
        service: "notification-service",
        eventId: event.eventId,
      });
      return;
    }

    const booking = await notificationRepository.getBookingContext(
      event.data.bookingId
    );
    if (!booking || !booking.host.profile) {
      logger.warn("Booking not found for appointment.created event", {
        service: "notification-service",
        eventId: event.eventId,
        bookingId: event.data.bookingId,
      });
      return;
    }

    const hostName = booking.host.profile.fullName;
    const when = formatEventWindow(
      event.data.startTime,
      event.data.endTime,
      booking.guestTimeZone || booking.host.profile.timeZone
    );
    const subject = `Booking Confirmed: ${booking.appointmentType.title} with ${hostName}`;
    const text = [
      `Hi ${booking.guestName},`,
      ``,
      `Your appointment "${booking.appointmentType.title}" with ${hostName} is confirmed.`,
      `When: ${when}`,
      `Location: ${booking.appointmentType.location}`,
      ``,
      `Thank you for using Schedula.`,
    ].join("\n");

    const html = `
      <div style="font-family: sans-serif; line-height: 1.5; color: #111827;">
        <h2 style="margin-bottom: 8px;">Booking Confirmed</h2>
        <p>Hi ${booking.guestName},</p>
        <p>Your <strong>${booking.appointmentType.title}</strong> with <strong>${hostName}</strong> is confirmed.</p>
        <ul>
          <li><strong>When:</strong> ${when}</li>
          <li><strong>Location:</strong> ${booking.appointmentType.location}</li>
        </ul>
        <p style="color: #6b7280; font-size: 13px;">Sent by Schedula</p>
      </div>
    `;

    const log = await notificationRepository.upsertPendingLog({
      eventId: event.eventId,
      eventType: event.eventType,
      bookingId: booking.id,
      recipientEmail: event.data.guestEmail,
      subject,
      bodyPreview: text,
    });

    try {
      const result = await sendNotificationEmail({
        to: event.data.guestEmail,
        subject,
        text,
        html,
      });
      await notificationRepository.markSent(log.id);
      logger.info("Processed appointment.created notification", {
        service: "notification-service",
        eventId: event.eventId,
        bookingId: booking.id,
        deliveryMode: result.mode,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await notificationRepository.markFailed(log.id, message);
      throw err;
    }
  },

  async processAppointmentCancelled(
    event: AppointmentCancelledEvent
  ): Promise<void> {
    const existing = await notificationRepository.findByEventId(event.eventId);
    if (existing && existing.status === NotificationStatus.SENT) {
      logger.info("Skipping duplicate appointment.cancelled event", {
        service: "notification-service",
        eventId: event.eventId,
      });
      return;
    }

    const booking = await notificationRepository.getBookingContext(
      event.data.bookingId
    );
    if (!booking || !booking.host.profile) {
      logger.warn("Booking not found for appointment.cancelled event", {
        service: "notification-service",
        eventId: event.eventId,
        bookingId: event.data.bookingId,
      });
      return;
    }

    const hostName = booking.host.profile.fullName;
    const when = formatEventWindow(
      event.data.startTime,
      event.data.endTime,
      booking.guestTimeZone || booking.host.profile.timeZone
    );
    const subject = `Booking Cancelled: ${booking.appointmentType.title} with ${hostName}`;
    const text = [
      `Hi ${booking.guestName},`,
      ``,
      `Your appointment "${booking.appointmentType.title}" with ${hostName} scheduled for ${when} has been cancelled.`,
      event.data.reason ? `Reason: ${event.data.reason}` : "",
      ``,
      `You can book a new time using the host's Schedula link.`,
    ]
      .filter(Boolean)
      .join("\n");

    const html = `
      <div style="font-family: sans-serif; line-height: 1.5; color: #111827;">
        <h2 style="margin-bottom: 8px;">Booking Cancelled</h2>
        <p>Hi ${booking.guestName},</p>
        <p>Your <strong>${booking.appointmentType.title}</strong> with <strong>${hostName}</strong> scheduled for ${when} has been cancelled.</p>
        ${event.data.reason ? `<p><strong>Reason:</strong> ${event.data.reason}</p>` : ""}
        <p style="color: #6b7280; font-size: 13px;">Sent by Schedula</p>
      </div>
    `;

    const log = await notificationRepository.upsertPendingLog({
      eventId: event.eventId,
      eventType: event.eventType,
      bookingId: booking.id,
      recipientEmail: event.data.guestEmail,
      subject,
      bodyPreview: text,
    });

    try {
      const result = await sendNotificationEmail({
        to: event.data.guestEmail,
        subject,
        text,
        html,
      });
      await notificationRepository.markSent(log.id);
      logger.info("Processed appointment.cancelled notification", {
        service: "notification-service",
        eventId: event.eventId,
        bookingId: booking.id,
        deliveryMode: result.mode,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await notificationRepository.markFailed(log.id, message);
      throw err;
    }
  },
};
