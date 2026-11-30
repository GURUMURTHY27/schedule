import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required (Aiven PostgreSQL connection string)."),
  VALKEY_URL: z.string().optional().default(""),
  KAFKA_BROKERS: z.string().optional().default(""),
  KAFKA_USERNAME: z.string().optional().default(""),
  KAFKA_PASSWORD: z.string().optional().default(""),
  KAFKA_CLIENT_ID: z.string().default("schedula"),
  KAFKA_SSL: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v.toLowerCase() !== "false"),
  KAFKA_SASL_MECHANISM: z
    .enum(["scram-sha-256", "scram-sha-512", "plain"])
    .optional()
    .default("scram-sha-256"),
  KAFKA_CA_CERT: z.string().optional().default(""),
  SESSION_SECRET: z
    .string()
    .min(16, "SESSION_SECRET must be at least 16 characters long."),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("Schedula <no-reply@schedula.app>"),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid or missing environment configuration:\n${details}\n\nCheck .env against .env.example.`
    );
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function isValkeyConfigured(): boolean {
  return Boolean(process.env.VALKEY_URL && process.env.VALKEY_URL.trim().length > 0);
}

export function isKafkaConfigured(): boolean {
  return Boolean(
    process.env.KAFKA_BROKERS && process.env.KAFKA_BROKERS.trim().length > 0
  );
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_HOST.trim().length > 0 &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASSWORD
  );
}
