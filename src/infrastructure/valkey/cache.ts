import { getValkeyClient } from "./client";
import { logger } from "@/shared/logger/logger";

export const VALKEY_TTL = {
  AVAILABILITY_SECONDS: 300, // 5 minutes
  PROFILE_SECONDS: 600, // 10 minutes
  SLOT_LOCK_MS: 15_000, // 15 seconds
  RATE_LIMIT_SECONDS: 60, // 1 minute window
  IDEMPOTENCY_SECONDS: 86_400, // 24 hours
} as const;

export const valkeyKeys = {
  availability: (hostId: string, date: string, appointmentTypeId: string) =>
    `availability:host:${hostId}:${date}:${appointmentTypeId}`,
  availabilityPattern: (hostId: string, date?: string) =>
    date
      ? `availability:host:${hostId}:${date}:*`
      : `availability:host:${hostId}:*`,
  profileByUsername: (username: string) =>
    `profile:username:${username.toLowerCase()}`,
  slotLock: (hostId: string, date: string, time: string) =>
    `lock:host:${hostId}:${date}:${time}`,
  rateLimit: (scope: string, identifier: string) =>
    `ratelimit:${scope}:${identifier}`,
  idempotency: (scope: string, key: string) => `idempotency:${scope}:${key}`,
};

export async function getCachedJson<T>(key: string): Promise<T | null> {
  const client = getValkeyClient();
  if (!client) return null;
  try {
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn("Valkey cache get failed", {
      service: "valkey",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function setCachedJson<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;
  try {
    await client.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch (err) {
    logger.warn("Valkey cache set failed", {
      service: "valkey",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function deleteKey(key: string): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;
  try {
    await client.del(key);
  } catch (err) {
    logger.warn("Valkey delete failed", {
      service: "valkey",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function deleteByPattern(pattern: string): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;
  try {
    let cursor = "0";
    do {
      const [nextCursor, keys] = await client.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        100
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== "0");
  } catch (err) {
    logger.warn("Valkey pattern delete failed", {
      service: "valkey",
      pattern,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function invalidateAvailabilityCache(
  hostId: string,
  date?: string
): Promise<void> {
  await deleteByPattern(valkeyKeys.availabilityPattern(hostId, date));
}

export async function invalidateProfileCache(username: string): Promise<void> {
  await deleteKey(valkeyKeys.profileByUsername(username));
}
