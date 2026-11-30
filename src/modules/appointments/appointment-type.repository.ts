import { prisma } from "@/infrastructure/postgres/client";

export const appointmentTypeRepository = {
  async findManyByHost(hostId: string, onlyActive = false) {
    return prisma.appointmentType.findMany({
      where: {
        hostId,
        ...(onlyActive ? { isActive: true } : {}),
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    });
  },

  async findById(id: string) {
    return prisma.appointmentType.findUnique({
      where: { id },
    });
  },

  async findByHostAndSlug(hostId: string, slug: string) {
    return prisma.appointmentType.findUnique({
      where: { hostId_slug: { hostId, slug } },
    });
  },

  async create(data: {
    hostId: string;
    title: string;
    slug: string;
    description: string | null;
    durationMinutes: number;
    location: string;
    color: string;
    isActive: boolean;
  }) {
    return prisma.appointmentType.create({ data });
  },

  async update(
    id: string,
    data: Partial<{
      title: string;
      slug: string;
      description: string | null;
      durationMinutes: number;
      location: string;
      color: string;
      isActive: boolean;
    }>
  ) {
    return prisma.appointmentType.update({
      where: { id },
      data,
    });
  },

  async delete(id: string) {
    return prisma.appointmentType.delete({
      where: { id },
    });
  },

  async countBookings(appointmentTypeId: string) {
    return prisma.booking.count({
      where: { appointmentTypeId },
    });
  },
};
