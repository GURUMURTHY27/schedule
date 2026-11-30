import { getValkeyClient } from "./client";
import { VALKEY_TTL, valkeyKeys } from "./cache";
import { RateLimitError } from "@/shared/errors/app-error";
import { logger } from "@/shared/logger/logger";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
}

export async function checkRateLimit(
  scope: string,
  identifier: string,
  limit: number,
  windowSeconds: number = VALKEY_TTL.RATE_LIMIT_SECONDS
): Promise<RateLimitResult> {
  const client = getValkeyClient();
  if (!client) {
    return { allowed: true, remaining: limit, resetSeconds: windowSeconds };
  }

  const key = valkeyKeys.rateLimit(scope, identifier);
  try {
    const count = await client.incr(key);
    if (count === 1) {
      await client.expire(key, windowSeconds);
    }
    const ttl = await client.ttl(key);
    const resetSeconds = ttl > 0 ? ttl : windowSeconds;
    const remaining = Math.max(0, limit - count);

    if (count > limit) {
      throw new RateLimitError(
        `Rate limit exceeded for ${scope}. Please retry in ${resetSeconds}s.`,
        resetSeconds
      );
    }

    return { allowed: true, remaining, resetSeconds };
  } catch (err) {
    if (err instanceof RateLimitError) {
      throw err;
    }
    logger.warn("Valkey rate limit check failed; allowing request", {
      service: "valkey",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
    return { allowed: true, remaining: limit, resetSeconds: windowSeconds };
  }
}
