import "dotenv/config";
import { createKafkaClient } from "@/infrastructure/kafka/client";
import {
  KAFKA_CONSUMER_GROUPS,
  KAFKA_TOPICS,
} from "@/infrastructure/kafka/topics";
import {
  AppointmentCancelledEventSchema,
  AppointmentCreatedEventSchema,
} from "@/events/contracts";
import { notificationService } from "@/modules/notifications/notification.service";
import { prisma } from "@/infrastructure/postgres/client";
import { isKafkaConfigured } from "@/config/env";
import { logger } from "@/shared/logger/logger";

const MAX_PROCESSING_RETRIES = 3;

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run() {
  if (!isKafkaConfigured()) {
    logger.error(
      "KAFKA_BROKERS is not configured. Set Aiven Kafka variables in .env before starting notification-worker.",
      { service: "notification-worker" }
    );
    process.exit(1);
  }

  const kafka = createKafkaClient();
  const consumer = kafka.consumer({
    groupId: KAFKA_CONSUMER_GROUPS.NOTIFICATION_SERVICE,
  });

  await consumer.connect();
  await consumer.subscribe({
    topic: KAFKA_TOPICS.APPOINTMENT_CREATED,
    fromBeginning: false,
  });
  await consumer.subscribe({
    topic: KAFKA_TOPICS.APPOINTMENT_CANCELLED,
    fromBeginning: false,
  });

  logger.info("Schedula Notification Worker connected and subscribed", {
    service: "notification-worker",
    groupId: KAFKA_CONSUMER_GROUPS.NOTIFICATION_SERVICE,
    topics: [
      KAFKA_TOPICS.APPOINTMENT_CREATED,
      KAFKA_TOPICS.APPOINTMENT_CANCELLED,
    ],
  });

  await consumer.run({
    autoCommit: false,
    eachMessage: async ({ topic, partition, message }) => {
      const rawValue = message.value?.toString("utf8");
      if (!rawValue) {
        await consumer.commitOffsets([
          {
            topic,
            partition,
            offset: (Number(message.offset) + 1).toString(),
          },
        ]);
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawValue);
      } catch (err) {
        logger.error("Invalid JSON payload in Kafka message; skipping", {
          service: "notification-worker",
          topic,
          partition,
          offset: message.offset,
          error: err instanceof Error ? err.message : String(err),
        });
        await consumer.commitOffsets([
          {
            topic,
            partition,
            offset: (Number(message.offset) + 1).toString(),
          },
        ]);
        return;
      }

      let lastError: unknown = null;
      for (let attempt = 1; attempt <= MAX_PROCESSING_RETRIES; attempt++) {
        try {
          if (topic === KAFKA_TOPICS.APPOINTMENT_CREATED) {
            const event = AppointmentCreatedEventSchema.parse(parsedJson);
            await notificationService.processAppointmentCreated(event);
          } else if (topic === KAFKA_TOPICS.APPOINTMENT_CANCELLED) {
            const event = AppointmentCancelledEventSchema.parse(parsedJson);
            await notificationService.processAppointmentCancelled(event);
          } else {
            logger.warn("Received message on unexpected topic", {
              service: "notification-worker",
              topic,
            });
          }

          await consumer.commitOffsets([
            {
              topic,
              partition,
              offset: (Number(message.offset) + 1).toString(),
            },
          ]);
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          logger.warn("Error processing Kafka notification message", {
            service: "notification-worker",
            topic,
            partition,
            offset: message.offset,
            attempt,
            error: err instanceof Error ? err.message : String(err),
          });
          if (attempt < MAX_PROCESSING_RETRIES) {
            await sleep(500 * attempt);
          }
        }
      }

      if (lastError) {
        logger.error(
          "Exhausted retries for Kafka message; offset NOT committed so it can be reprocessed",
          {
            service: "notification-worker",
            topic,
            partition,
            offset: message.offset,
            error:
              lastError instanceof Error ? lastError.message : String(lastError),
          }
        );
        throw lastError;
      }
    },
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down notification worker...`, {
      service: "notification-worker",
    });
    await consumer.disconnect();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

run().catch((err) => {
  logger.error("Notification worker fatal error", {
    service: "notification-worker",
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
