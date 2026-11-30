import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, BookingStatus, NotificationStatus, OutboxStatus } from "@prisma/client";
import { DateTime } from "luxon";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Schedula database...");

  const passwordHash = await bcrypt.hash("Password123!", 12);

  const host = await prisma.user.upsert({
    where: { email: "charan@schedula.app" },
    update: {},
    create: {
      email: "charan@schedula.app",
      passwordHash,
      profile: {
        create: {
          fullName: "Prof. Charan Kumar",
          username: "charan",
          bio: "Professor of Distributed Systems & Cloud Architecture. Book 1:1 mentoring, technical consultations, or project discussions.",
          timeZone: "Asia/Kolkata",
          bufferMinutes: 10,
          minNoticeMinutes: 60,
          maxAdvanceDays: 30,
        },
      },
    },
    include: { profile: true },
  });

  // Availability rules: Mon (1) through Fri (5) 09:00 - 17:00
  for (let day = 0; day <= 6; day++) {
    const isWeekday = day >= 1 && day <= 5;
    await prisma.availabilityRule.upsert({
      where: {
        hostId_dayOfWeek: { hostId: host.id, dayOfWeek: day },
      },
      update: {},
      create: {
        hostId: host.id,
        dayOfWeek: day,
        isEnabled: isWeekday,
        startTime: "09:00",
        endTime: "17:00",
      },
    });
  }

  // Lunch breaks Mon-Fri 13:00 - 14:00
  const existingBreaks = await prisma.availabilityBreak.count({
    where: { hostId: host.id },
  });
  if (existingBreaks === 0) {
    await prisma.availabilityBreak.createMany({
      data: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
        hostId: host.id,
        dayOfWeek,
        startTime: "13:00",
        endTime: "14:00",
        label: "Lunch Break",
      })),
    });
  }

  // Appointment types
  const appointmentTypesData = [
    {
      title: "Student Mentoring",
      slug: "student-mentoring",
      description:
        "1-on-1 academic advising, career guidance, and research direction.",
      durationMinutes: 30,
      location: "Google Meet",
      color: "#2563eb",
      isActive: true,
    },
    {
      title: "Technical Consultation",
      slug: "technical-consultation",
      description:
        "Architecture review, PostgreSQL/Kafka design, and debugging help.",
      durationMinutes: 45,
      location: "Zoom Meeting",
      color: "#0f766e",
      isActive: true,
    },
    {
      title: "Project Discussion",
      slug: "project-discussion",
      description:
        "Deep-dive capstone project milestone review and planning.",
      durationMinutes: 60,
      location: "Academic Block B-402 / Meet",
      color: "#4338ca",
      isActive: true,
    },
  ];

  const appointmentTypes = [];
  for (const item of appointmentTypesData) {
    const created = await prisma.appointmentType.upsert({
      where: { hostId_slug: { hostId: host.id, slug: item.slug } },
      update: {},
      create: { ...item, hostId: host.id },
    });
    appointmentTypes.push(created);
  }

  // Seed sample bookings if none exist
  const bookingCount = await prisma.booking.count({
    where: { hostId: host.id },
  });

  if (bookingCount === 0 && appointmentTypes.length >= 2) {
    const tomorrow = DateTime.now()
      .setZone("Asia/Kolkata")
      .plus({ days: 2 })
      .set({ hour: 10, minute: 0, second: 0, millisecond: 0 });

    const upcomingStart = tomorrow.toUTC().toJSDate();
    const upcomingEnd = tomorrow.plus({ minutes: 30 }).toUTC().toJSDate();

    const yesterday = DateTime.now()
      .setZone("Asia/Kolkata")
      .minus({ days: 2 })
      .set({ hour: 15, minute: 0, second: 0, millisecond: 0 });

    const pastStart = yesterday.toUTC().toJSDate();
    const pastEnd = yesterday.plus({ minutes: 45 }).toUTC().toJSDate();

    const upcomingBooking = await prisma.booking.create({
      data: {
        hostId: host.id,
        appointmentTypeId: appointmentTypes[0].id,
        guestName: "Ananya Sharma",
        guestEmail: "ananya.sharma@university.edu",
        guestNotes: "Would like to discuss distributed consensus paper topics.",
        guestTimeZone: "Asia/Kolkata",
        startTime: upcomingStart,
        endTime: upcomingEnd,
        status: BookingStatus.CONFIRMED,
        history: {
          create: {
            previousStatus: null,
            newStatus: BookingStatus.CONFIRMED,
            changedBy: "guest",
            note: "Initial booking confirmed",
          },
        },
      },
    });

    await prisma.notificationLog.create({
      data: {
        eventId: `seed-evt-${upcomingBooking.id}`,
        eventType: "appointment.created",
        bookingId: upcomingBooking.id,
        recipientEmail: upcomingBooking.guestEmail,
        status: NotificationStatus.SENT,
        subject: "Booking Confirmed: Student Mentoring with Prof. Charan Kumar",
        bodyPreview: "Your 30-minute Student Mentoring session is confirmed.",
        attempts: 1,
        sentAt: new Date(),
      },
    });

    await prisma.outboxEvent.create({
      data: {
        aggregateType: "booking",
        aggregateId: upcomingBooking.id,
        eventType: "appointment.created",
        topic: "appointment-created",
        status: OutboxStatus.PUBLISHED,
        attempts: 1,
        publishedAt: new Date(),
        payload: {
          eventId: `seed-evt-${upcomingBooking.id}`,
          eventType: "appointment.created",
          eventVersion: 1,
          occurredAt: new Date().toISOString(),
          data: {
            bookingId: upcomingBooking.id,
            hostId: host.id,
            guestEmail: upcomingBooking.guestEmail,
            appointmentTypeId: appointmentTypes[0].id,
            startTime: upcomingStart.toISOString(),
            endTime: upcomingEnd.toISOString(),
          },
        },
      },
    });

    await prisma.booking.create({
      data: {
        hostId: host.id,
        appointmentTypeId: appointmentTypes[1].id,
        guestName: "Rohan Verma",
        guestEmail: "rohan.verma@example.com",
        guestNotes: "Reviewing Aiven Kafka partitioning strategy.",
        guestTimeZone: "Asia/Kolkata",
        startTime: pastStart,
        endTime: pastEnd,
        status: BookingStatus.COMPLETED,
        history: {
          create: [
            {
              previousStatus: null,
              newStatus: BookingStatus.CONFIRMED,
              changedBy: "guest",
              note: "Initial booking confirmed",
            },
            {
              previousStatus: BookingStatus.CONFIRMED,
              newStatus: BookingStatus.COMPLETED,
              changedBy: `host:${host.id}`,
              note: "Marked completed after session",
            },
          ],
        },
      },
    });
  }

  console.log("Seed complete. Demo host: charan@schedula.app / Password123!");
  console.log("Public booking link: /book/charan");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
