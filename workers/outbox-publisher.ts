import "dotenv/config";
import { OutboxStatus } from "@prisma/client";
import { prisma } from "@/infrastructure/postgres/client";
import {
  disconnectKafkaProducer,
  publishKafkaMessage,
} from "@/infrastructure/kafka/producer";
import { isKafkaConfigured } from "@/config/env";
import { logger } from "@/shared/logger/logger";

const POLL_INTERVAL_MS = 3_000;
const BATCH_SIZE = 20;
const MAX_ATTEMPTS = 10;

let isShuttingDown = false;

interface ClaimedOutboxRow {
  id: string;
  aggregateId: string;
  eventType: string;
  topic: string;
  payload: unknown;
  attempts: number;
}

async function claimPendingBatch(): Promise<ClaimedOutboxRow[]> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        aggregate_id: string;
        event_type: string;
        topic: string;
        payload: unknown;
        attempts: number;
      }>
    >`
      SELECT id, aggregate_id, event_type, topic, payload, attempts
      FROM outbox_events
      WHERE status IN ('PENDING', 'FAILED')
        AND attempts < ${MAX_ATTEMPTS}
        AND next_retry_at <= NOW()
      ORDER BY created_at ASC
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    `;

    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    await tx.outboxEvent.updateMany({
      where: { id: { in: ids } },
      data: { status: OutboxStatus.PROCESSING },
    });

    return rows.map((r) => ({
      id: r.id,
      aggregateId: r.aggregate_id,
      eventType: r.event_type,
      topic: r.topic,
      payload: r.payload,
      attempts: r.attempts,
    }));
  });
}

async function processOutboxBatch(): Promise<number> {
  if (!isKafkaConfigured()) {
    logger.warn("KAFKA_BROKERS not set; outbox publisher waiting for config.", {
      service: "outbox-publisher",
    });
    return 0;
  }

  const batch = await claimPendingBatch();
  if (batch.length === 0) return 0;

  for (const event of batch) {
    try {
      await publishKafkaMessage({
        topic: event.topic,
        key: event.aggregateId,
        value: event.payload,
        headers: {
          "x-event-type": event.eventType,
          "x-outbox-id": event.id,
        },
      });

      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: OutboxStatus.PUBLISHED,
          publishedAt: new Date(),
          lastError: null,
        },
      });

      logger.info("Published outbox event to Kafka", {
        service: "outbox-publisher",
        outboxId: event.id,
        topic: event.topic,
        eventType: event.eventType,
        aggregateId: event.aggregateId,
      });
    } catch (err) {
      const nextAttempts = event.attempts + 1;
      const backoffSeconds = Math.min(30 * Math.pow(2, nextAttempts - 1), 900);
      const nextRetryAt = new Date(Date.now() + backoffSeconds * 1000);
      const message = err instanceof Error ? err.message : String(err);

      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: OutboxStatus.FAILED,
          attempts: nextAttempts,
          lastError: message,
          nextRetryAt,
        },
      });

      logger.error("Failed to publish outbox event", {
        service: "outbox-publisher",
        outboxId: event.id,
        attempts: nextAttempts,
        nextRetryAt: nextRetryAt.toISOString(),
        error: message,
      });
    }
  }

  return batch.length;
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run() {
  logger.info("Starting Schedula Outbox Publisher...", {
    service: "outbox-publisher",
  });

  while (!isShuttingDown) {
    try {
      const processed = await processOutboxBatch();
      if (processed < BATCH_SIZE) {
        await sleep(POLL_INTERVAL_MS);
      }
    } catch (err) {
      logger.error("Outbox publisher loop error", {
        service: "outbox-publisher",
        error: err instanceof Error ? err.message : String(err),
      });
      await sleep(POLL_INTERVAL_MS);
    }
  }
}

async function shutdown(signal: string) {
  logger.info(`Received ${signal}, shutting down outbox publisher...`, {
    service: "outbox-publisher",
  });
  isShuttingDown = true;
  await disconnectKafkaProducer();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

void run();
