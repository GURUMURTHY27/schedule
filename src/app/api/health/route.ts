import { prisma } from "@/infrastructure/postgres/client";
import { getValkeyClient } from "@/infrastructure/valkey/client";
import { isKafkaConfigured, isSmtpConfigured, isValkeyConfigured } from "@/config/env";
import { ok } from "@/shared/utils/api-response";

export async function GET() {
  let postgresStatus: "connected" | "error" = "error";
  try {
    await prisma.$queryRaw`SELECT 1`;
    postgresStatus = "connected";
  } catch {
    postgresStatus = "error";
  }

  let valkeyStatus: "connected" | "not_configured" | "error" = "not_configured";
  if (isValkeyConfigured()) {
    try {
      const client = getValkeyClient();
      if (client) {
        const pong = await client.ping();
        valkeyStatus = pong === "PONG" ? "connected" : "error";
      }
    } catch {
      valkeyStatus = "error";
    }
  }

  return ok({
    status: postgresStatus === "connected" ? "healthy" : "degraded",
    services: {
      postgres: postgresStatus,
      valkey: valkeyStatus,
      kafka: isKafkaConfigured() ? "configured" : "not_configured",
      smtp: isSmtpConfigured() ? "configured" : "dev_logger",
    },
    timestamp: new Date().toISOString(),
  });
}
