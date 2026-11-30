import { randomUUID } from "crypto";
import { getValkeyClient } from "./client";
import { VALKEY_TTL, valkeyKeys } from "./cache";
import { logger } from "@/shared/logger/logger";

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export interface SlotLockHandle {
  acquired: boolean;
  key: string;
  token: string;
  release: () => Promise<void>;
}

/**
 * Attempts to acquire a short-lived atomic slot lock in Aiven Valkey.
 * Uses SET key token PX ttl NX so only one concurrent request can hold it.
 * Note: PostgreSQL remains the final source-of-truth guarantee against double booking.
 */
export async function acquireSlotLock(
  hostId: string,
  date: string,
  time: string,
  ttlMs: number = VALKEY_TTL.SLOT_LOCK_MS
): Promise<SlotLockHandle> {
  const key = valkeyKeys.slotLock(hostId, date, time);
  const token = randomUUID();
  const client = getValkeyClient();

  if (!client) {
    return {
      acquired: true,
      key,
      token,
      release: async () => {},
    };
  }

  try {
    const result = await client.set(key, token, "PX", ttlMs, "NX");
    const acquired = result === "OK";

    return {
      acquired,
      key,
      token,
      release: async () => {
        if (!acquired) return;
        try {
          await client.eval(RELEASE_LOCK_LUA, 1, key, token);
        } catch (err) {
          logger.warn("Failed to release Valkey slot lock", {
            service: "valkey",
            key,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      },
    };
  } catch (err) {
    // Degrade gracefully to PostgreSQL transaction protection if Valkey is temporarily unreachable
    logger.warn("Valkey slot lock error; falling back to PostgreSQL lock", {
      service: "valkey",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      acquired: true,
      key,
      token,
      release: async () => {},
    };
  }
}
