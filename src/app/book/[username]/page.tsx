import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { userService } from "@/modules/users/user.service";
import { appointmentTypeService } from "@/modules/appointments/appointment-type.service";
import { PublicBookingFlow } from "@/components/booking/PublicBookingFlow";
import { NotFoundError } from "@/shared/errors/app-error";

export const dynamic = "force-dynamic";

export default async function PublicBookingPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;

  let host;
  try {
    host = await userService.getPublicProfileByUsername(username);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const appointmentTypes = await appointmentTypeService.listActiveForHost(
    host.userId
  );

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 flex flex-col">
      <div className="max-w-5xl w-full mx-auto mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white">
            <CalendarCheck className="h-4 w-4" />
          </span>
          Schedula
        </Link>
        <Link
          href="/login"
          className="text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          Host Sign In
        </Link>
      </div>

      <main className="flex-1">
        <PublicBookingFlow host={host} appointmentTypes={appointmentTypes} />
      </main>
    </div>
  );
}
