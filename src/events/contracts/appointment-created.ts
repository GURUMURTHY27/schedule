import { z } from "zod";

export const APPOINTMENT_CREATED_TOPIC = "appointment-created" as const;
export const APPOINTMENT_CREATED_EVENT_TYPE = "appointment.created" as const;

export const AppointmentCreatedEventSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.literal(APPOINTMENT_CREATED_EVENT_TYPE),
  eventVersion: z.literal(1),
  occurredAt: z.string().datetime(),
  data: z.object({
    bookingId: z.string().uuid(),
    hostId: z.string().uuid(),
    guestEmail: z.string().email(),
    appointmentTypeId: z.string().uuid(),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
  }),
});

export type AppointmentCreatedEvent = z.infer<
  typeof AppointmentCreatedEventSchema
>;

export function buildAppointmentCreatedEvent(params: {
  eventId: string;
  bookingId: string;
  hostId: string;
  guestEmail: string;
  appointmentTypeId: string;
  startTime: Date;
  endTime: Date;
  occurredAt?: Date;
}): AppointmentCreatedEvent {
  return {
    eventId: params.eventId,
    eventType: APPOINTMENT_CREATED_EVENT_TYPE,
    eventVersion: 1,
    occurredAt: (params.occurredAt ?? new Date()).toISOString(),
    data: {
      bookingId: params.bookingId,
      hostId: params.hostId,
      guestEmail: params.guestEmail,
      appointmentTypeId: params.appointmentTypeId,
      startTime: params.startTime.toISOString(),
      endTime: params.endTime.toISOString(),
    },
  };
}
