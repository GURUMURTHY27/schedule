import { z } from "zod";

export const APPOINTMENT_CANCELLED_TOPIC = "appointment-cancelled" as const;
export const APPOINTMENT_CANCELLED_EVENT_TYPE = "appointment.cancelled" as const;

export const AppointmentCancelledEventSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.literal(APPOINTMENT_CANCELLED_EVENT_TYPE),
  eventVersion: z.literal(1),
  occurredAt: z.string().datetime(),
  data: z.object({
    bookingId: z.string().uuid(),
    hostId: z.string().uuid(),
    guestEmail: z.string().email(),
    appointmentTypeId: z.string().uuid(),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    cancelledBy: z.enum(["host", "guest", "system"]),
    reason: z.string().max(500).nullable().optional(),
  }),
});

export type AppointmentCancelledEvent = z.infer<
  typeof AppointmentCancelledEventSchema
>;

export function buildAppointmentCancelledEvent(params: {
  eventId: string;
  bookingId: string;
  hostId: string;
  guestEmail: string;
  appointmentTypeId: string;
  startTime: Date;
  endTime: Date;
  cancelledBy: "host" | "guest" | "system";
  reason?: string | null;
  occurredAt?: Date;
}): AppointmentCancelledEvent {
  return {
    eventId: params.eventId,
    eventType: APPOINTMENT_CANCELLED_EVENT_TYPE,
    eventVersion: 1,
    occurredAt: (params.occurredAt ?? new Date()).toISOString(),
    data: {
      bookingId: params.bookingId,
      hostId: params.hostId,
      guestEmail: params.guestEmail,
      appointmentTypeId: params.appointmentTypeId,
      startTime: params.startTime.toISOString(),
      endTime: params.endTime.toISOString(),
      cancelledBy: params.cancelledBy,
      reason: params.reason ?? null,
    },
  };
}
