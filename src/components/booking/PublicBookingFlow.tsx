"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DateTime } from "luxon";
import {
  Clock,
  MapPin,
  Globe,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Loader2,
  CalendarDays,
} from "lucide-react";
import type { PublicHostProfile } from "@/modules/users/user.types";
import type { AppointmentTypeDto } from "@/modules/appointments/appointment-type.types";
import type { CalculatedSlot } from "@/modules/availability/availability.types";
import { COMMON_TIMEZONES } from "@/shared/utils/timezone";

export function PublicBookingFlow({
  host,
  appointmentTypes,
}: {
  host: PublicHostProfile;
  appointmentTypes: AppointmentTypeDto[];
}) {
  const router = useRouter();
  const [selectedType, setSelectedType] = useState<AppointmentTypeDto | null>(
    appointmentTypes.length === 1 ? appointmentTypes[0] : null
  );

  const [guestTimeZone, setGuestTimeZone] = useState<string>(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || host.timeZone;
    } catch {
      return host.timeZone;
    }
  });

  const [currentMonth, setCurrentMonth] = useState(() =>
    DateTime.now().setZone(host.timeZone).startOf("month")
  );
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    DateTime.now().setZone(host.timeZone).toFormat("yyyy-MM-dd")
  );

  const [slots, setSlots] = useState<CalculatedSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<CalculatedSlot | null>(null);

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestNotes, setGuestNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const tzOptions = useMemo(
    () => Array.from(new Set([guestTimeZone, host.timeZone, ...COMMON_TIMEZONES])),
    [guestTimeZone, host.timeZone]
  );

  useEffect(() => {
    if (!selectedType || !selectedDate) return;
    let cancelled = false;

    async function loadSlots() {
      setSlotsLoading(true);
      setSlotsError(null);
      setSelectedSlot(null);

      try {
        const params = new URLSearchParams({
          username: host.username,
          appointmentTypeId: selectedType!.id,
          date: selectedDate,
        });
        const res = await fetch(`/api/availability/slots?${params.toString()}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setSlotsError(json?.error?.message || "Could not load available slots");
          setSlots([]);
          return;
        }
        setSlots(json.data.slots ?? []);
      } catch {
        if (!cancelled) {
          setSlotsError("Network error loading slots");
          setSlots([]);
        }
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    }

    void loadSlots();
    return () => {
      cancelled = true;
    };
  }, [host.username, selectedType, selectedDate]);

  // Calendar grid days
  const calendarDays = useMemo(() => {
    const startOfMonth = currentMonth.startOf("month");
    const daysInMonth = startOfMonth.daysInMonth ?? 30;
    // Luxon weekday: 1 (Mon) .. 7 (Sun). Convert to 0 (Sun) .. 6 (Sat)
    const leadingBlanks = startOfMonth.weekday === 7 ? 0 : startOfMonth.weekday;
    const cells: Array<{ dateStr: string; dayNum: number; disabled: boolean } | null> = [];

    for (let i = 0; i < leadingBlanks; i++) {
      cells.push(null);
    }

    const todayHost = DateTime.now().setZone(host.timeZone).startOf("day");
    const maxDayHost = todayHost.plus({ days: host.maxAdvanceDays });

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = startOfMonth.set({ day: d });
      const disabled = dt < todayHost || dt > maxDayHost;
      cells.push({
        dateStr: dt.toFormat("yyyy-MM-dd"),
        dayNum: d,
        disabled,
      });
    }

    return cells;
  }, [currentMonth, host.timeZone, host.maxAdvanceDays]);

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedType || !selectedSlot) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          username: host.username,
          appointmentTypeId: selectedType.id,
          startTime: selectedSlot.startTimeUtc,
          guestName,
          guestEmail,
          guestNotes: guestNotes || null,
          guestTimeZone,
          idempotencyKey,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setSubmitError(
          json?.error?.message || "Unable to complete booking. Please try another slot."
        );
        // Generate a fresh idempotency key if this attempt failed with conflict
        if (res.status === 409 && typeof crypto !== "undefined" && "randomUUID" in crypto) {
          setIdempotencyKey(crypto.randomUUID());
        }
        return;
      }

      const bookingId = json.data.booking.id;
      router.push(
        `/book/${host.username}/confirmed?bookingId=${encodeURIComponent(bookingId)}`
      );
    } catch {
      setSubmitError("Network error while confirming booking.");
    } finally {
      setSubmitting(false);
    }
  }

  if (appointmentTypes.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center max-w-lg mx-auto">
        <h1 className="text-xl font-semibold text-slate-900">{host.fullName}</h1>
        <p className="mt-2 text-sm text-slate-600">
          This host currently has no active appointment types available for booking.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Host & Appointment Summary Column */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 p-6 sm:p-8 bg-slate-50/50 space-y-6">
          <div className="flex items-center gap-3.5">
            {host.profileImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={host.profileImage}
                alt={host.fullName}
                className="h-12 w-12 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="h-12 w-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-semibold text-lg shrink-0">
                {host.fullName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">
                @{host.username}
              </div>
              <h1 className="text-lg font-semibold text-slate-900 truncate">
                {host.fullName}
              </h1>
            </div>
          </div>

          {host.bio && (
            <p className="text-sm text-slate-600 leading-relaxed">{host.bio}</p>
          )}

          {selectedType && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: selectedType.color }}
                />
                <h2 className="font-semibold text-sm text-slate-900">
                  {selectedType.title}
                </h2>
              </div>
              {selectedType.description && (
                <p className="text-xs text-slate-600">
                  {selectedType.description}
                </p>
              )}
              <div className="pt-1 space-y-1 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  <span>{selectedType.durationMinutes} min</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{selectedType.location}</span>
                </div>
              </div>
              {appointmentTypes.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedType(null);
                    setSelectedSlot(null);
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Change appointment type
                </button>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200/80">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1.5">
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              Your Time Zone
            </label>
            <select
              value={guestTimeZone}
              onChange={(e) => setGuestTimeZone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              {tzOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Host time zone: {host.timeZone}
            </p>
          </div>
        </div>

        {/* Right Interactive Booking Column */}
        <div className="lg:col-span-8 p-6 sm:p-8">
          {!selectedType ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">
                Select an Appointment Type
              </h2>
              <div className="grid grid-cols-1 gap-3">
                {appointmentTypes.map((type) => (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => setSelectedType(type)}
                    className="text-left rounded-xl border border-slate-200 p-4 hover:border-blue-500 hover:bg-blue-50/30 transition flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: type.color }}
                        />
                        <span className="font-semibold text-slate-900">
                          {type.title}
                        </span>
                      </div>
                      {type.description && (
                        <p className="text-sm text-slate-600">
                          {type.description}
                        </p>
                      )}
                      <div className="pt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {type.durationMinutes} min
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {type.location}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-blue-600 shrink-0 self-center">
                      Select →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : selectedSlot ? (
            /* Step 3: Guest Details Form */
            <div className="space-y-5 max-w-lg">
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to time slots
              </button>

              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Enter Your Details
                </h2>
                <p className="mt-1 text-sm text-slate-600 flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-blue-600" />
                  {DateTime.fromISO(selectedSlot.startTimeUtc, { zone: "utc" })
                    .setZone(guestTimeZone)
                    .toFormat("cccc, LLLL d, yyyy 'at' HH:mm")}{" "}
                  ({guestTimeZone})
                </p>
              </div>

              {submitError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {submitError}
                </div>
              )}

              <form onSubmit={handleConfirmBooking} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Alex Johnson"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Notes (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={guestNotes}
                    onChange={(e) => setGuestNotes(e.target.value)}
                    placeholder="Share anything that will help prepare for our meeting."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? "Confirming Booking..." : "Confirm Booking"}
                </button>
              </form>
            </div>
          ) : (
            /* Step 2: Calendar + Available Slots */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold text-slate-900">
                    {currentMonth.toFormat("LLLL yyyy")}
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentMonth((m) => m.minus({ months: 1 }))
                      }
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentMonth((m) => m.plus({ months: 1 }))
                      }
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                      aria-label="Next month"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-400 mb-2">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                    (d) => (
                      <div key={d} className="py-1">
                        {d}
                      </div>
                    )
                  )}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} />;
                    }
                    const isSelected = cell.dateStr === selectedDate;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        disabled={cell.disabled}
                        onClick={() => setSelectedDate(cell.dateStr)}
                        className={`h-9 rounded-lg text-sm font-medium transition ${
                          isSelected
                            ? "bg-blue-600 text-white"
                            : cell.disabled
                            ? "text-slate-300 cursor-not-allowed"
                            : "text-slate-800 hover:bg-blue-50 hover:text-blue-700"
                        }`}
                      >
                        {cell.dayNum}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-3">
                  Available times for{" "}
                  {DateTime.fromFormat(selectedDate, "yyyy-MM-dd").toFormat(
                    "ccc, LLL d"
                  )}
                </h3>

                {slotsLoading ? (
                  <div className="py-12 flex items-center justify-center text-sm text-slate-500 gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking availability...
                  </div>
                ) : slotsError ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {slotsError}
                  </div>
                ) : slots.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                    No open slots on this date. Please select another day.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                    {slots.map((slot) => {
                      const guestLabel = DateTime.fromISO(slot.startTimeUtc, {
                        zone: "utc",
                      })
                        .setZone(guestTimeZone)
                        .toFormat("HH:mm");
                      return (
                        <button
                          key={slot.startTimeUtc}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition"
                        >
                          {guestLabel}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
