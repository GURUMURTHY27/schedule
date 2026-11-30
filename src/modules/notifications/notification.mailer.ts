import nodemailer from "nodemailer";
import { isSmtpConfigured } from "@/config/env";
import { logger } from "@/shared/logger/logger";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendNotificationEmail(message: EmailMessage): Promise<{
  mode: "smtp" | "dev-logger";
}> {
  if (!isSmtpConfigured()) {
    logger.info("DEV NOTIFICATION LOGGER (SMTP not configured)", {
      service: "notification-mailer",
      to: message.to,
      subject: message.subject,
      preview: message.text,
    });
    return { mode: "dev-logger" };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || "Schedula <no-reply@schedula.app>",
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });

  return { mode: "smtp" };
}
