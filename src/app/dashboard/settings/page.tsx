import Link from "next/link";
import { Database, Cpu, Mail, Server } from "lucide-react";
import { authService } from "@/modules/auth/auth.service";
import {
  isKafkaConfigured,
  isSmtpConfigured,
  isValkeyConfigured,
} from "@/config/env";
import { getValkeyClient } from "@/infrastructure/valkey/client";
import { prisma } from "@/infrastructure/postgres/client";

export const dynamic = "force-dynamic";

export default async function DashboardSettingsPage() {
  const host = await authService.requireAuthenticatedHost();

  let pgConnected = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    pgConnected = true;
  } catch {
    pgConnected = false;
  }

  let valkeyStatus = "Not configured (pass-through mode)";
  if (isValkeyConfigured()) {
    try {
      const client = getValkeyClient();
      const pong = client ? await client.ping() : null;
      valkeyStatus = pong === "PONG" ? "Connected (Aiven Valkey)" : "Connection error";
    } catch {
      valkeyStatus = "Connection error";
    }
  }

  const kafkaStatus = isKafkaConfigured()
    ? "Configured (Aiven Kafka)"
    : "Not configured (set KAFKA_BROKERS in .env)";

  const smtpStatus = isSmtpConfigured()
    ? "Configured (SMTP delivery active)"
    : "Development Logger (console output)";

  const services = [
    {
      name: "Aiven PostgreSQL",
      description: "Primary relational database, transactions, and outbox table",
      status: pgConnected ? "Connected" : "Unavailable",
      ok: pgConnected,
      icon: Database,
    },
    {
      name: "Aiven Valkey",
      description: "Availability cache, slot locks, rate limiting, idempotency",
      status: valkeyStatus,
      ok: valkeyStatus.startsWith("Connected"),
      icon: Cpu,
    },
    {
      name: "Aiven Kafka",
      description: "Event bus for appointment-created and appointment-cancelled",
      status: kafkaStatus,
      ok: isKafkaConfigured(),
      icon: Server,
    },
    {
      name: "Notification Delivery",
      description: "SMTP mailer or development logger in notification worker",
      status: smtpStatus,
      ok: true,
      icon: Mail,
    },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Settings & Infrastructure
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Account configuration and live status of Aiven services.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {services.map((svc) => {
          const Icon = svc.icon;
          return (
            <div
              key={svc.name}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <span className="h-9 w-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {svc.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {svc.description}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium self-start sm:self-center ${
                  svc.ok
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    svc.ok ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {svc.status}
              </span>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <h2 className="font-semibold text-slate-900">Public Booking URL</h2>
        <p className="text-sm text-slate-600">
          Share this link with students, clients, or colleagues so they can book
          slots directly:
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <code className="text-sm font-mono text-slate-800">
            /book/{host.username}
          </code>
          <div className="flex gap-2">
            <Link
              href="/dashboard/profile"
              className="text-xs font-medium text-slate-700 hover:underline"
            >
              Change username
            </Link>
            <Link
              href={`/book/${host.username}`}
              target="_blank"
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Open page →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
