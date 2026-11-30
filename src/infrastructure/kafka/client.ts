import { Kafka, logLevel, type SASLOptions } from "kafkajs";
import { ConfigurationError } from "@/shared/errors/app-error";

export function createKafkaClient(): Kafka {
  const brokersRaw = process.env.KAFKA_BROKERS ?? "";
  const brokers = brokersRaw
    .split(",")
    .map((b) => b.trim())
    .filter(Boolean);

  if (brokers.length === 0) {
    throw new ConfigurationError(
      "KAFKA_BROKERS is not configured. Provide your Aiven Kafka broker URL."
    );
  }

  const clientId = process.env.KAFKA_CLIENT_ID || "schedula";
  const sslEnabled = (process.env.KAFKA_SSL ?? "true").toLowerCase() !== "false";
  const username = process.env.KAFKA_USERNAME?.trim();
  const password = process.env.KAFKA_PASSWORD?.trim();
  const mechanism = (process.env.KAFKA_SASL_MECHANISM || "scram-sha-256") as
    | "scram-sha-256"
    | "scram-sha-512"
    | "plain";

  const caCertRaw = process.env.KAFKA_CA_CERT?.trim();
  let ca: string | undefined;
  if (caCertRaw) {
    ca = caCertRaw.includes("BEGIN CERTIFICATE")
      ? caCertRaw
      : Buffer.from(caCertRaw, "base64").toString("utf8");
  }

  let sasl: SASLOptions | undefined;
  if (username && password) {
    sasl = {
      mechanism,
      username,
      password,
    } as SASLOptions;
  }

  return new Kafka({
    clientId,
    brokers,
    ssl: sslEnabled
      ? ca
        ? { rejectUnauthorized: true, ca: [ca] }
        : { rejectUnauthorized: true }
      : false,
    sasl,
    logLevel: logLevel.WARN,
    connectionTimeout: 10_000,
    requestTimeout: 30_000,
    retry: {
      initialRetryTime: 300,
      retries: 8,
    },
  });
}
