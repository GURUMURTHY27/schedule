import type { Producer } from "kafkajs";
import { createKafkaClient } from "./client";
import { logger } from "@/shared/logger/logger";

let producerInstance: Producer | null = null;

export async function getKafkaProducer(): Promise<Producer> {
  if (producerInstance) {
    return producerInstance;
  }
  const kafka = createKafkaClient();
  const producer = kafka.producer({
    allowAutoTopicCreation: true,
    idempotent: true,
  });
  await producer.connect();
  producerInstance = producer;
  logger.info("Kafka producer connected", { service: "kafka-producer" });
  return producerInstance;
}

export async function publishKafkaMessage(params: {
  topic: string;
  key: string;
  value: unknown;
  headers?: Record<string, string>;
}): Promise<void> {
  const producer = await getKafkaProducer();
  await producer.send({
    topic: params.topic,
    messages: [
      {
        key: params.key,
        value: JSON.stringify(params.value),
        headers: params.headers,
      },
    ],
  });
}

export async function disconnectKafkaProducer(): Promise<void> {
  if (producerInstance) {
    await producerInstance.disconnect();
    producerInstance = null;
  }
}
