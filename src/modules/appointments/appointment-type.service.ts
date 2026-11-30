import { appointmentTypeRepository } from "./appointment-type.repository";
import type {
  CreateAppointmentTypeInput,
  UpdateAppointmentTypeInput,
} from "./appointment-type.schema";
import type { AppointmentTypeDto } from "./appointment-type.types";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/shared/errors/app-error";
import { invalidateAvailabilityCache } from "@/infrastructure/valkey/cache";

function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "appointment"
  );
}

function toDto(record: {
  id: string;
  hostId: string;
  title: string;
  slug: string;
  description: string | null;
  durationMinutes: number;
  location: string;
  color: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): AppointmentTypeDto {
  return {
    id: record.id,
    hostId: record.hostId,
    title: record.title,
    slug: record.slug,
    description: record.description,
    durationMinutes: record.durationMinutes,
    location: record.location,
    color: record.color,
    isActive: record.isActive,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export const appointmentTypeService = {
  async listForHost(hostId: string): Promise<AppointmentTypeDto[]> {
    const records = await appointmentTypeRepository.findManyByHost(hostId, false);
    return records.map(toDto);
  },

  async listActiveForHost(hostId: string): Promise<AppointmentTypeDto[]> {
    const records = await appointmentTypeRepository.findManyByHost(hostId, true);
    return records.map(toDto);
  },

  async getByIdForHost(
    id: string,
    hostId: string
  ): Promise<AppointmentTypeDto> {
    const record = await appointmentTypeRepository.findById(id);
    if (!record) {
      throw new NotFoundError("Appointment type not found");
    }
    if (record.hostId !== hostId) {
      throw new ForbiddenError("You cannot access this appointment type");
    }
    return toDto(record);
  },

  async create(
    hostId: string,
    input: CreateAppointmentTypeInput
  ): Promise<AppointmentTypeDto> {
    const baseSlug = slugify(input.title);
    let slug = baseSlug;
    let suffix = 1;

    while (await appointmentTypeRepository.findByHostAndSlug(hostId, slug)) {
      suffix += 1;
      slug = `${baseSlug}-${suffix}`;
    }

    const created = await appointmentTypeRepository.create({
      hostId,
      title: input.title,
      slug,
      description: input.description ?? null,
      durationMinutes: input.durationMinutes,
      location: input.location,
      color: input.color,
      isActive: input.isActive,
    });

    await invalidateAvailabilityCache(hostId);
    return toDto(created);
  },

  async update(
    id: string,
    hostId: string,
    input: UpdateAppointmentTypeInput
  ): Promise<AppointmentTypeDto> {
    const existing = await appointmentTypeRepository.findById(id);
    if (!existing) {
      throw new NotFoundError("Appointment type not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot modify this appointment type");
    }

    const updated = await appointmentTypeRepository.update(id, {
      title: input.title,
      description: input.description,
      durationMinutes: input.durationMinutes,
      location: input.location,
      color: input.color,
      isActive: input.isActive,
    });

    await invalidateAvailabilityCache(hostId);
    return toDto(updated);
  },

  async remove(id: string, hostId: string): Promise<void> {
    const existing = await appointmentTypeRepository.findById(id);
    if (!existing) {
      throw new NotFoundError("Appointment type not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot delete this appointment type");
    }

    const bookingCount = await appointmentTypeRepository.countBookings(id);
    if (bookingCount > 0) {
      throw new ConflictError(
        "Cannot delete an appointment type that has existing bookings. Deactivate it instead."
      );
    }

    await appointmentTypeRepository.delete(id);
    await invalidateAvailabilityCache(hostId);
  },
};
