"use client";

import { useState } from "react";
import { DateTime } from "luxon";
import {
  Calendar,
  Mail,
  MapPin,
  Clock,
  X,
  CheckCircle2,
  XCircle,
  CalendarClock,
  Loader2,
} from "lucide-react";
import type { BookingDto } from "@/modules/bookings/booking.types";

const STATUS_FILTERS = ["ALL", "CONFIRMED", "PENDING", "COMPLETED", "CANCELLED"] as const;

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-blue-50 text-blue-700 border-blue-200",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200",
};

export function BookingsManager({
  initialBookings,
  hostTimeZone,
}: {
  initialBookings: BookingDto[];
  hostTimeZone: string;
}) {
  const [bookings, setBookings] = useState<BookingDto[]>(initialBookings);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("ALL");
  const [selected, setSelected] = useState<BookingDto | null>(null);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [rescheduleDateTime, setRescheduleDateTime] = useState("");
  const [actionReason, setActionReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const visibleBookings =
    filter === "ALL"
      ? bookings
      : bookings.filter((b) => b.status === filter);

  async function performAction(
    bookingId: string,
    payload: {
      action: "confirm" | "cancel" | "complete" | "reschedule";
      reason?: string;
      newStartTime?: string;
    }
  ) {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json?.error?.message || "Failed to update booking");
        return;
      }

      const updated: BookingDto = json.data.booking;
      setBookings((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
      setSelected(updated);
      setRescheduleMode(false);
      setActionReason("");
    } catch {
      setActionError("Network error while updating booking");
    } finally {
      setActionLoading(false);
    }
  }

  function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !rescheduleDateTime) return;
    const dt = DateTime.fromISO(rescheduleDateTime, { zone: hostTimeZone });
    if (!dt.isValid) {
      setActionError("Invalid date/time");
      return;
    }
    void performAction(selected.id, {
      action: "reschedule",
      newStartTime: dt.toUTC().toISO()!,
      reason: actionReason || undefined,
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Bookings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          View, confirm, reschedule, or cancel guest appointments ({hostTimeZone}).
        </p>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
              filter === tab
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {visibleBookings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No bookings match the selected filter.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {visibleBookings.map((booking) => {
            const startDt = DateTime.fromISO(booking.startTime, {
              zone: "utc",
            }).setZone(hostTimeZone);
            const endDt = DateTime.fromISO(booking.endTime, {
              zone: "utc",
            }).setZone(hostTimeZone);

            return (
              <div
                key={booking.id}
                onClick={() => {
                  setSelected(booking);
                  setRescheduleMode(false);
                  setActionError(null);
                }}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: booking.appointmentTypeColor }}
                    />
                    <span className="font-medium text-sm text-slate-900 truncate">
                      {booking.guestName}
                    </span>
                    <span className="text-xs text-slate-500 truncate">
                      {booking.guestEmail}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="font-medium text-slate-700">
                      {booking.appointmentTypeTitle}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {startDt.toFormat("ccc, LLL d, yyyy")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {startDt.toFormat("HH:mm")} – {endDt.toFormat("HH:mm")}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-center">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      STATUS_BADGE[booking.status] ??
                      "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {booking.status}
                  </span>
                  <span className="text-xs font-medium text-blue-600">
                    Details →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Details & Actions Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span
                  className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium mb-2 ${
                    STATUS_BADGE[selected.status] ??
                    "bg-slate-100 text-slate-700"
                  }`}
                >
                  {selected.status}
                </span>
                <h2 className="text-lg font-semibold text-slate-900">
                  {selected.appointmentTypeTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {actionError}
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
              <div className="flex items-center gap-2 text-slate-800">
                <Calendar className="h-4 w-4 text-slate-400" />
                <span>
                  {DateTime.fromISO(selected.startTime, { zone: "utc" })
                    .setZone(hostTimeZone)
                    .toFormat("cccc, LLLL d, yyyy 'at' HH:mm")}{" "}
                  –{" "}
                  {DateTime.fromISO(selected.endTime, { zone: "utc" })
                    .setZone(hostTimeZone)
                    .toFormat("HH:mm")}{" "}
                  ({hostTimeZone})
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <MapPin className="h-4 w-4 text-slate-400" />
                <span>{selected.appointmentTypeLocation}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Mail className="h-4 w-4 text-slate-400" />
                <span>
                  {selected.guestName} ({selected.guestEmail})
                </span>
              </div>
              {selected.guestNotes && (
                <div className="pt-2 border-t border-slate-200 text-slate-600 text-xs">
                  <strong className="text-slate-700">Guest notes:</strong>{" "}
                  {selected.guestNotes}
                </div>
              )}
              {selected.cancellationReason && (
                <div className="pt-2 border-t border-slate-200 text-rose-700 text-xs">
                  <strong>Cancellation reason:</strong>{" "}
                  {selected.cancellationReason}
                </div>
              )}
            </div>

            {/* Host Actions */}
            {selected.status !== "CANCELLED" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Note / Reason (optional)
                  </label>
                  <input
                    type="text"
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Optional note for booking history or cancellation"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {selected.status === "PENDING" && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() =>
                        performAction(selected.id, {
                          action: "confirm",
                          reason: actionReason || undefined,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm
                    </button>
                  )}

                  {selected.status === "CONFIRMED" && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() =>
                        performAction(selected.id, {
                          action: "complete",
                          reason: actionReason || undefined,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Completed
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => setRescheduleMode((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    Reschedule
                  </button>

                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      performAction(selected.id, {
                        action: "cancel",
                        reason: actionReason || "Cancelled by host",
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Booking
                  </button>
                </div>

                {rescheduleMode && (
                  <form
                    onSubmit={handleRescheduleSubmit}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3"
                  >
                    <label className="block text-xs font-medium text-slate-700">
                      New Start Date & Time ({hostTimeZone})
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="datetime-local"
                        required
                        value={rescheduleDateTime}
                        onChange={(e) => setRescheduleDateTime(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        {actionLoading && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Save New Time
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* History Timeline */}
            {selected.history && selected.history.length > 0 && (
              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Booking History
                </h3>
                <div className="space-y-2.5">
                  {selected.history.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-medium text-slate-800">
                          {item.previousStatus
                            ? `${item.previousStatus} → ${item.newStatus}`
                            : item.newStatus}
                        </span>
                        {item.note && (
                          <p className="text-slate-500 mt-0.5">{item.note}</p>
                        )}
                      </div>
                      <span className="text-slate-400 shrink-0">
                        {DateTime.fromISO(item.createdAt, { zone: "utc" })
                          .setZone(hostTimeZone)
                          .toFormat("LLL d, HH:mm")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
