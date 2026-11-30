import test from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import { calculateAvailableSlots } from "../src/modules/availability/availability.calculator";
import {
  AppointmentCancelledEventSchema,
  AppointmentCreatedEventSchema,
  buildAppointmentCancelledEvent,
  buildAppointmentCreatedEvent,
} from "../src/events/contracts";
import { hashPassword, verifyPassword } from "../src/modules/auth/auth.password";
import {
  createSessionToken,
  verifySessionToken,
} from "../src/modules/auth/auth.session";

test("calculateAvailableSlots respects working hours, breaks, buffer, and existing bookings", () => {
  const hostTimeZone = "Asia/Kolkata";
  const targetDate = "2026-12-05";
  // Set "now" to 2026-12-04T00:00:00Z so 2026-12-05 is well within notice & maxAdvance
  const nowUtc = new Date("2026-12-04T00:00:00.000Z");

  // Existing booking from 10:00 to 10:30 IST
  const existingStart = DateTime.fromFormat("2026-12-05 10:00", "yyyy-MM-dd HH:mm", {
    zone: hostTimeZone,
  })
    .toUTC()
    .toJSDate();
  const existingEnd = DateTime.fromFormat("2026-12-05 10:30", "yyyy-MM-dd HH:mm", {
    zone: hostTimeZone,
  })
    .toUTC()
    .toJSDate();

  const slots = calculateAvailableSlots({
    date: targetDate,
    hostTimeZone,
    durationMinutes: 30,
    bufferMinutes: 15,
    minNoticeMinutes: 60,
    maxAdvanceDays: 30,
    nowUtc,
    rule: {
      isEnabled: true,
      startTime: "09:00",
      endTime: "13:00",
    },
    breaks: [{ startTime: "12:00", endTime: "12:30" }],
    isUnavailableDate: false,
    existingBookings: [{ startTime: existingStart, endTime: existingEnd }],
  });

  const labels = slots.map((s) => s.hostTimeLabel);

  // 09:00 - 09:30 is valid (ends 09:30, 30m before 10:00 -> respects 15m buffer)
  assert.ok(labels.includes("09:00"), "Expected 09:00 to be available");
  // 09:30 - 10:00 would touch 10:00 booking with 15m buffer -> must be excluded
  assert.ok(!labels.includes("09:30"), "Expected 09:30 to be blocked by buffer");
  // 10:00 - 10:30 is booked -> must be excluded
  assert.ok(!labels.includes("10:00"), "Expected 10:00 to be blocked by booking");
  // 10:30 - 11:00 overlaps 15m post-booking buffer -> must be excluded
  assert.ok(!labels.includes("10:30"), "Expected 10:30 to be blocked by buffer");
  // 10:45 - 11:15 starts 15m after 10:30 -> valid!
  assert.ok(labels.includes("10:45"), "Expected 10:45 to be available");
  // 12:00 - 12:30 is break -> excluded
  assert.ok(!labels.includes("12:00"), "Expected 12:00 to be blocked by break");
  // 12:30 - 13:00 is valid
  assert.ok(labels.includes("12:30"), "Expected 12:30 to be available");
});

test("calculateAvailableSlots returns empty array for unavailable dates", () => {
  const slots = calculateAvailableSlots({
    date: "2026-12-05",
    hostTimeZone: "UTC",
    durationMinutes: 30,
    bufferMinutes: 0,
    minNoticeMinutes: 0,
    maxAdvanceDays: 30,
    nowUtc: new Date("2026-12-04T00:00:00.000Z"),
    rule: { isEnabled: true, startTime: "09:00", endTime: "17:00" },
    breaks: [],
    isUnavailableDate: true,
    existingBookings: [],
  });
  assert.equal(slots.length, 0);
});

test("Kafka event contracts validate appointment.created and appointment.cancelled payloads", () => {
  const created = buildAppointmentCreatedEvent({
    eventId: "evt-1",
    bookingId: "11111111-1111-4111-8111-111111111111",
    hostId: "22222222-2222-4222-8222-222222222222",
    guestEmail: "guest@example.com",
    appointmentTypeId: "33333333-3333-4333-8333-333333333333",
    startTime: new Date("2026-12-05T10:00:00.000Z"),
    endTime: new Date("2026-12-05T10:30:00.000Z"),
  });

  const parsedCreated = AppointmentCreatedEventSchema.parse(created);
  assert.equal(parsedCreated.eventVersion, 1);
  assert.equal(parsedCreated.eventType, "appointment.created");

  const cancelled = buildAppointmentCancelledEvent({
    eventId: "evt-2",
    bookingId: "11111111-1111-4111-8111-111111111111",
    hostId: "22222222-2222-4222-8222-222222222222",
    guestEmail: "guest@example.com",
    appointmentTypeId: "33333333-3333-4333-8333-333333333333",
    startTime: new Date("2026-12-05T10:00:00.000Z"),
    endTime: new Date("2026-12-05T10:30:00.000Z"),
    cancelledBy: "host",
    reason: "Schedule conflict",
  });

  const parsedCancelled = AppointmentCancelledEventSchema.parse(cancelled);
  assert.equal(parsedCancelled.eventType, "appointment.cancelled");
  assert.equal(parsedCancelled.data.cancelledBy, "host");
});

test("Password hashing and session JWT round-trip", async () => {
  const hash = await hashPassword("SuperSecret123!");
  assert.equal(await verifyPassword("SuperSecret123!", hash), true);
  assert.equal(await verifyPassword("WrongPassword", hash), false);

  const token = await createSessionToken({
    userId: "user-123",
    email: "host@schedula.app",
    username: "charan",
  });
  const payload = await verifySessionToken(token);
  assert.deepEqual(payload, {
    userId: "user-123",
    email: "host@schedula.app",
    username: "charan",
  });
});
