import { getValkeyClient } from "./client";
import { VALKEY_TTL, valkeyKeys } from "./cache";
import { logger } from "@/shared/logger/logger";

export async function getIdempotentResponse<T>(
  scope: string,
  idempotencyKey: string
): Promise<T | null> {
  const client = getValkeyClient();
  if (!client) return null;

  const key = valkeyKeys.idempotency(scope, idempotencyKey);
  try {
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn("Valkey idempotency get failed", {
      service: "valkey",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function saveIdempotentResponse<T>(
  scope: string,
  idempotencyKey: string,
  payload: T,
  ttlSeconds: number = VALKEY_TTL.IDEMPOTENCY_SECONDS
): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  const key = valkeyKeys.idempotency(scope, idempotencyKey);
  try {
    await client.set(key, JSON.stringify(payload), "EX", ttlSeconds);
  } catch (err) {
    logger.warn("Valkey idempotency save failed", {
      service: "valkey",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
