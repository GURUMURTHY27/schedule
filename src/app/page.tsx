import Link from "next/link";
import {
  CalendarCheck,
  Clock,
  ArrowRight,
  ShieldCheck,
  Zap,
  BellRing,
} from "lucide-react";
import { authService } from "@/modules/auth/auth.service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const host = await authService.getCurrentHost();

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-semibold text-lg tracking-tight">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <CalendarCheck className="h-4 w-4" />
            </span>
            <span>Schedula</span>
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              href="/book/charan"
              className="hidden sm:inline-flex text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-2"
            >
              Demo Booking Page
            </Link>
            {host ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition"
              >
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-2"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-20 sm:pt-24 sm:pb-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Modular Monolith • Aiven PostgreSQL, Valkey & Kafka
            </div>
            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.12]">
              Effortless scheduling for mentors, consultants, and teams.
            </h1>
            <p className="mt-5 text-lg text-slate-600 leading-relaxed max-w-2xl">
              Configure your working hours, define appointment types, and share one
              clean booking link. Guests pick a slot in their timezone—with
              transactional conflict protection and event-driven notifications.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={host ? "/dashboard" : "/register"}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition"
              >
                {host ? "Open Host Dashboard" : "Create your booking link"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/book/charan"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                View Live Demo (/book/charan)
              </Link>
            </div>
          </div>

          <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                <Clock className="h-5 w-5" />
              </div>
              <h2 className="font-semibold text-slate-900">
                Dynamic Timezone Availability
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Calculates open slots from working hours, break windows, buffer
                times, minimum notice, and unavailable dates—cached in Aiven
                Valkey.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="font-semibold text-slate-900">
                Zero Double-Booking Guarantees
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Short-lived Valkey atomic slot locks combined with PostgreSQL
                advisory transaction locks and idempotency keys prevent duplicate
                bookings.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <BellRing className="h-5 w-5" />
              </div>
              <h2 className="font-semibold text-slate-900">
                Transactional Outbox & Kafka
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Every booking or cancellation writes to PostgreSQL and an outbox
                table atomically, publishing to Aiven Kafka for reliable worker
                notifications.
              </p>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50 py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-blue-600">
                <Zap className="h-4 w-4" />
                Ready in 60 seconds
              </div>
              <h3 className="mt-1 text-xl font-semibold text-slate-900">
                Try the seeded host account or create your own
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Demo login: <code className="font-mono text-slate-800">charan@schedula.app</code> /{" "}
                <code className="font-mono text-slate-800">Password123!</code>
              </p>
            </div>
            <Link
              href="/login"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 transition"
            >
              Sign in as Demo Host
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Schedula — Service-Driven Appointment Booking SaaS</span>
          <span>Next.js • Prisma • Aiven PostgreSQL • Valkey • Kafka</span>
        </div>
      </footer>
    </div>
  );
}
