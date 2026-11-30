import { prisma } from "@/infrastructure/postgres/client";

export const userRepository = {
  async findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { profile: true },
    });
  },

  async findById(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
  },

  async findProfileByUsername(username: string) {
    return prisma.userProfile.findUnique({
      where: { username: username.toLowerCase() },
      include: { user: { select: { id: true, email: true } } },
    });
  },

  async createHostWithDefaults(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    username: string;
    timeZone: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash: input.passwordHash,
          profile: {
            create: {
              fullName: input.fullName,
              username: input.username.toLowerCase(),
              timeZone: input.timeZone,
              bufferMinutes: 0,
              minNoticeMinutes: 60,
              maxAdvanceDays: 30,
            },
          },
        },
        include: { profile: true },
      });

      // Seed default Mon-Fri 09:00-17:00 availability rules for new host
      await tx.availabilityRule.createMany({
        data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          hostId: user.id,
          dayOfWeek,
          isEnabled: dayOfWeek >= 1 && dayOfWeek <= 5,
          startTime: "09:00",
          endTime: "17:00",
        })),
      });

      return user;
    });
  },

  async updateProfile(
    userId: string,
    data: {
      fullName: string;
      username: string;
      profileImage?: string | null;
      bio?: string | null;
      timeZone: string;
    }
  ) {
    return prisma.userProfile.update({
      where: { userId },
      data: {
        fullName: data.fullName,
        username: data.username.toLowerCase(),
        profileImage: data.profileImage ?? null,
        bio: data.bio ?? null,
        timeZone: data.timeZone,
      },
      include: { user: { select: { email: true } } },
    });
  },
};
