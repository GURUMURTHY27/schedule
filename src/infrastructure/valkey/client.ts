import Redis from "ioredis";
import { isValkeyConfigured } from "@/config/env";
import { logger } from "@/shared/logger/logger";

const globalForValkey = globalThis as unknown as {
  valkeyClient: Redis | null | undefined;
  valkeyWarned: boolean | undefined;
};

export function getValkeyClient(): Redis | null {
  if (!isValkeyConfigured()) {
    if (!globalForValkey.valkeyWarned) {
      logger.warn(
        "VALKEY_URL is not configured; Valkey caching, slot locks, and rate limiting are running in pass-through mode.",
        { service: "valkey" }
      );
      globalForValkey.valkeyWarned = true;
    }
    return null;
  }

  if (globalForValkey.valkeyClient) {
    return globalForValkey.valkeyClient;
  }

  const url = process.env.VALKEY_URL!;
  const isTls = url.startsWith("rediss://");

  const client = new Redis(url, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: false,
    tls: isTls ? { rejectUnauthorized: false } : undefined,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 200, 2000);
    },
  });

  client.on("error", (err) => {
    logger.error("Valkey connection error", {
      service: "valkey",
      error: err.message,
    });
  });

  client.on("connect", () => {
    logger.info("Connected to Aiven Valkey", { service: "valkey" });
  });

  globalForValkey.valkeyClient = client;
  return client;
}
