import Link from "next/link";
import { DateTime } from "luxon";
import {
  CalendarDays,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  ExternalLink,
  SlidersHorizontal,
} from "lucide-react";
import { authService } from "@/modules/auth/auth.service";
import { bookingService } from "@/modules/bookings/booking.service";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-blue-50 text-blue-700 border-blue-200",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200",
};

export default async function DashboardOverviewPage() {
  const host = await authService.requireAuthenticatedHost();
  const summary = await bookingService.getDashboardSummary(host.userId);

  const stats = [
    {
      label: "Total Appointments",
      value: summary.totalAppointments,
      icon: CalendarDays,
      color: "text-slate-700 bg-slate-100",
    },
    {
      label: "Upcoming",
      value: summary.upcomingAppointments,
      icon: Clock,
      color: "text-blue-700 bg-blue-50",
    },
    {
      label: "Completed",
      value: summary.completedAppointments,
      icon: CheckCircle2,
      color: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Cancelled",
      value: summary.cancelledAppointments,
      icon: XCircle,
      color: "text-rose-700 bg-rose-50",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back, {host.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Here is your live scheduling overview in{" "}
            <span className="font-medium text-slate-800">{host.timeZone}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/appointments"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 transition"
          >
            <Plus className="h-4 w-4" />
            New Appointment Type
          </Link>
          <Link
            href={`/book/${host.username}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            View Booking Page
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600">
                  {stat.label}
                </span>
                <span
                  className={`h-8 w-8 rounded-lg flex items-center justify-center ${stat.color}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-3xl font-semibold text-slate-900 tabular-nums">
                {stat.value}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Booking Activity */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">
              Recent Booking Activity
            </h2>
            <Link
              href="/dashboard/bookings"
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              View all bookings →
            </Link>
          </div>

          {summary.recentBookings.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No bookings yet. Share your public booking link{" "}
              <code className="font-mono text-slate-700">
                /book/{host.username}
              </code>{" "}
              to receive appointments.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentBookings.map((booking) => {
                const startDt = DateTime.fromISO(booking.startTime, {
                  zone: "utc",
                }).setZone(host.timeZone);
                return (
                  <div
                    key={booking.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: booking.appointmentTypeColor }}
                        />
                        <span className="font-medium text-sm text-slate-900 truncate">
                          {booking.guestName}
                        </span>
                        <span className="text-xs text-slate-500 truncate">
                          ({booking.guestEmail})
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600">
                        {booking.appointmentTypeTitle} •{" "}
                        {startDt.toFormat("ccc, LLL d 'at' HH:mm")}
                      </div>
                    </div>

                    <span
                      className={`inline-flex self-start sm:self-center items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        STATUS_BADGE[booking.status] ??
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 h-fit">
          <h2 className="font-semibold text-slate-900">Quick Actions</h2>
          <div className="space-y-2.5">
            <Link
              href="/dashboard/appointments"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              <span>Manage appointment types</span>
              <Plus className="h-4 w-4 text-slate-400" />
            </Link>
            <Link
              href="/dashboard/availability"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              <span>Configure working hours</span>
              <SlidersHorizontal className="h-4 w-4 text-slate-400" />
            </Link>
            <Link
              href="/dashboard/bookings"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              <span>Review upcoming bookings</span>
              <CalendarDays className="h-4 w-4 text-slate-400" />
            </Link>
            <Link
              href="/dashboard/profile"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              <span>Edit public profile & bio</span>
              <ExternalLink className="h-4 w-4 text-slate-400" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
