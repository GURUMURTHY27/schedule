import Link from "next/link";
import { notFound } from "next/navigation";
import { DateTime } from "luxon";
import {
  CheckCircle2,
  Calendar,
  Clock,
  MapPin,
  Mail,
  User,
} from "lucide-react";
import { bookingService } from "@/modules/bookings/booking.service";
import { NotFoundError } from "@/shared/errors/app-error";

export const dynamic = "force-dynamic";

export default async function BookingConfirmedPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ bookingId?: string }>;
}) {
  const { username } = await params;
  const { bookingId } = await searchParams;

  if (!bookingId) {
    notFound();
  }

  let confirmation;
  try {
    confirmation = await bookingService.getPublicConfirmation(bookingId);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const displayZone = confirmation.guestTimeZone || confirmation.hostTimeZone;
  const startDt = DateTime.fromISO(confirmation.startTime, {
    zone: "utc",
  }).setZone(displayZone);
  const endDt = DateTime.fromISO(confirmation.endTime, {
    zone: "utc",
  }).setZone(displayZone);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Booking Confirmed
          </h1>
          <p className="text-sm text-slate-600">
            Your appointment with{" "}
            <span className="font-medium text-slate-900">
              {confirmation.hostName}
            </span>{" "}
            is scheduled.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3 text-sm">
          <div className="font-semibold text-slate-900 text-base">
            {confirmation.appointmentTypeTitle}
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{startDt.toFormat("cccc, LLLL d, yyyy")}</span>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <Clock className="h-4 w-4 text-slate-400 shrink-0" />
            <span>
              {startDt.toFormat("HH:mm")} – {endDt.toFormat("HH:mm")} ({displayZone})
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{confirmation.appointmentTypeLocation}</span>
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-2">
            <div className="flex items-center gap-2.5 text-slate-700">
              <User className="h-4 w-4 text-slate-400 shrink-0" />
              <span>{confirmation.guestName}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700">
              <Mail className="h-4 w-4 text-slate-400 shrink-0" />
              <span>{confirmation.guestEmail}</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-center text-slate-500">
          A confirmation notification has been queued for{" "}
          <span className="font-medium text-slate-700">
            {confirmation.guestEmail}
          </span>
          . Reference ID:{" "}
          <code className="font-mono text-slate-700">{confirmation.id}</code>
        </p>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href={`/book/${username}`}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Book another slot
          </Link>
          <Link
            href="/"
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Back to Schedula
          </Link>
        </div>
      </div>
    </div>
  );
}
