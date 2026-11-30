import { DateTime } from "luxon";
import type { CalculatedSlot } from "./availability.types";

export interface SlotCalculationInput {
  date: string; // YYYY-MM-DD in hostTimeZone
  hostTimeZone: string;
  durationMinutes: number;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  nowUtc?: Date;
  rule: {
    isEnabled: boolean;
    startTime: string;
    endTime: string;
  } | null;
  breaks: Array<{
    startTime: string;
    endTime: string;
  }>;
  isUnavailableDate: boolean;
  existingBookings: Array<{
    startTime: Date;
    endTime: Date;
  }>;
}

function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function calculateAvailableSlots(
  input: SlotCalculationInput
): CalculatedSlot[] {
  if (input.isUnavailableDate || !input.rule || !input.rule.isEnabled) {
    return [];
  }

  const now = DateTime.fromJSDate(input.nowUtc ?? new Date(), { zone: "utc" });
  const hostToday = now.setZone(input.hostTimeZone).startOf("day");
  const targetDay = DateTime.fromFormat(input.date, "yyyy-MM-dd", {
    zone: input.hostTimeZone,
  }).startOf("day");

  if (!targetDay.isValid) {
    return [];
  }

  // Enforce maximum advance booking window
  const maxDay = hostToday.plus({ days: input.maxAdvanceDays });
  if (targetDay < hostToday || targetDay > maxDay) {
    return [];
  }

  const [startH, startM] = input.rule.startTime.split(":").map(Number);
  const [endH, endM] = input.rule.endTime.split(":").map(Number);

  const windowStart = targetDay.set({
    hour: startH,
    minute: startM,
    second: 0,
    millisecond: 0,
  });
  const windowEnd = targetDay.set({
    hour: endH,
    minute: endM,
    second: 0,
    millisecond: 0,
  });

  if (windowEnd <= windowStart) {
    return [];
  }

  const minAllowedStartMs = now
    .plus({ minutes: input.minNoticeMinutes })
    .toMillis();

  // Convert breaks on targetDay to UTC epoch millisecond intervals
  const breakIntervals = input.breaks.map((b) => {
    const [bh1, bm1] = b.startTime.split(":").map(Number);
    const [bh2, bm2] = b.endTime.split(":").map(Number);
    return {
      start: targetDay
        .set({ hour: bh1, minute: bm1, second: 0, millisecond: 0 })
        .toMillis(),
      end: targetDay
        .set({ hour: bh2, minute: bm2, second: 0, millisecond: 0 })
        .toMillis(),
    };
  });

  // Expand existing bookings by bufferMinutes on both sides so buffer is respected
  const bufferMs = input.bufferMinutes * 60_000;
  const bookingIntervals = input.existingBookings.map((booking) => ({
    start: booking.startTime.getTime() - bufferMs,
    end: booking.endTime.getTime() + bufferMs,
  }));

  const durationMs = input.durationMinutes * 60_000;
  // Step increment: 15 minutes for smooth UX (or durationMinutes if < 15)
  const stepMinutes = input.durationMinutes < 15 ? input.durationMinutes : 15;
  const stepMs = stepMinutes * 60_000;

  const slots: CalculatedSlot[] = [];
  let cursorMs = windowStart.toMillis();
  const windowEndMs = windowEnd.toMillis();

  while (cursorMs + durationMs <= windowEndMs) {
    const slotEndMs = cursorMs + durationMs;

    const meetsNotice = cursorMs >= minAllowedStartMs;
    const hitsBreak = breakIntervals.some((brk) =>
      intervalsOverlap(cursorMs, slotEndMs, brk.start, brk.end)
    );
    const hitsBooking = bookingIntervals.some((bk) =>
      intervalsOverlap(cursorMs, slotEndMs, bk.start, bk.end)
    );

    if (meetsNotice && !hitsBreak && !hitsBooking) {
      const startDt = DateTime.fromMillis(cursorMs, {
        zone: input.hostTimeZone,
      });
      const endDt = DateTime.fromMillis(slotEndMs, {
        zone: input.hostTimeZone,
      });

      slots.push({
        startTimeUtc: startDt.toUTC().toISO()!,
        endTimeUtc: endDt.toUTC().toISO()!,
        hostTimeLabel: startDt.toFormat("HH:mm"),
      });
    }

    cursorMs += stepMs;
  }

  return slots;
}
