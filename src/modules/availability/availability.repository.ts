import { BookingStatus } from "@prisma/client";
import { prisma } from "@/infrastructure/postgres/client";

export const availabilityRepository = {
  async getHostConfig(hostId: string) {
    const [profile, rules, breaks, unavailableDates] = await Promise.all([
      prisma.userProfile.findUnique({ where: { userId: hostId } }),
      prisma.availabilityRule.findMany({
        where: { hostId },
        orderBy: { dayOfWeek: "asc" },
      }),
      prisma.availabilityBreak.findMany({
        where: { hostId },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      }),
      prisma.unavailableDate.findMany({
        where: { hostId },
        orderBy: { date: "asc" },
      }),
    ]);

    return { profile, rules, breaks, unavailableDates };
  },

  async saveHostConfig(
    hostId: string,
    input: {
      timeZone: string;
      bufferMinutes: number;
      minNoticeMinutes: number;
      maxAdvanceDays: number;
      rules: Array<{
        dayOfWeek: number;
        isEnabled: boolean;
        startTime: string;
        endTime: string;
      }>;
      breaks: Array<{
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        label?: string | null;
      }>;
    }
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { userId: hostId },
        data: {
          timeZone: input.timeZone,
          bufferMinutes: input.bufferMinutes,
          minNoticeMinutes: input.minNoticeMinutes,
          maxAdvanceDays: input.maxAdvanceDays,
        },
      });

      for (const rule of input.rules) {
        await tx.availabilityRule.upsert({
          where: {
            hostId_dayOfWeek: { hostId, dayOfWeek: rule.dayOfWeek },
          },
          update: {
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          },
          create: {
            hostId,
            dayOfWeek: rule.dayOfWeek,
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          },
        });
      }

      await tx.availabilityBreak.deleteMany({ where: { hostId } });
      if (input.breaks.length > 0) {
        await tx.availabilityBreak.createMany({
          data: input.breaks.map((b) => ({
            hostId,
            dayOfWeek: b.dayOfWeek,
            startTime: b.startTime,
            endTime: b.endTime,
            label: b.label ?? null,
          })),
        });
      }
    });
  },

  async addUnavailableDate(hostId: string, date: string, reason: string | null) {
    return prisma.unavailableDate.upsert({
      where: { hostId_date: { hostId, date } },
      update: { reason },
      create: { hostId, date, reason },
    });
  },

  async findUnavailableDateById(id: string) {
    return prisma.unavailableDate.findUnique({ where: { id } });
  },

  async deleteUnavailableDate(id: string) {
    return prisma.unavailableDate.delete({ where: { id } });
  },

  async findActiveBookingsInRange(
    hostId: string,
    rangeStartUtc: Date,
    rangeEndUtc: Date
  ) {
    return prisma.booking.findMany({
      where: {
        hostId,
        status: {
          in: [BookingStatus.PENDING, BookingStatus.CONFIRMED],
        },
        startTime: { lt: rangeEndUtc },
        endTime: { gt: rangeStartUtc },
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
      },
      orderBy: { startTime: "asc" },
    });
  },
};
