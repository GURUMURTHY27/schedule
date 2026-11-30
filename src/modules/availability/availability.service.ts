import { DateTime } from "luxon";
import { availabilityRepository } from "./availability.repository";
import { calculateAvailableSlots } from "./availability.calculator";
import type {
  AddUnavailableDateInput,
  UpdateAvailabilityInput,
} from "./availability.schema";
import type {
  AvailabilitySlotsResponse,
  HostAvailabilityConfigDto,
  UnavailableDateDto,
} from "./availability.types";
import { userService } from "@/modules/users/user.service";
import { appointmentTypeRepository } from "@/modules/appointments/appointment-type.repository";
import {
  VALKEY_TTL,
  getCachedJson,
  invalidateAvailabilityCache,
  invalidateProfileCache,
  setCachedJson,
  valkeyKeys,
} from "@/infrastructure/valkey/cache";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors/app-error";

export const availabilityService = {
  async getHostConfig(hostId: string): Promise<HostAvailabilityConfigDto> {
    const { profile, rules, breaks, unavailableDates } =
      await availabilityRepository.getHostConfig(hostId);

    if (!profile) {
      throw new NotFoundError("Host profile not found");
    }

    return {
      timeZone: profile.timeZone,
      bufferMinutes: profile.bufferMinutes,
      minNoticeMinutes: profile.minNoticeMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
      rules: rules.map((r) => ({
        id: r.id,
        dayOfWeek: r.dayOfWeek,
        isEnabled: r.isEnabled,
        startTime: r.startTime,
        endTime: r.endTime,
      })),
      breaks: breaks.map((b) => ({
        id: b.id,
        dayOfWeek: b.dayOfWeek,
        startTime: b.startTime,
        endTime: b.endTime,
        label: b.label,
      })),
      unavailableDates: unavailableDates.map((u) => ({
        id: u.id,
        date: u.date,
        reason: u.reason,
      })),
    };
  },

  async updateHostConfig(
    hostId: string,
    input: UpdateAvailabilityInput
  ): Promise<HostAvailabilityConfigDto> {
    const { profile } = await availabilityRepository.getHostConfig(hostId);
    if (!profile) {
      throw new NotFoundError("Host profile not found");
    }

    await availabilityRepository.saveHostConfig(hostId, input);
    await invalidateAvailabilityCache(hostId);
    await invalidateProfileCache(profile.username);

    return this.getHostConfig(hostId);
  },

  async addUnavailableDate(
    hostId: string,
    input: AddUnavailableDateInput
  ): Promise<UnavailableDateDto> {
    const created = await availabilityRepository.addUnavailableDate(
      hostId,
      input.date,
      input.reason ?? null
    );
    await invalidateAvailabilityCache(hostId, input.date);
    return {
      id: created.id,
      date: created.date,
      reason: created.reason,
    };
  },

  async removeUnavailableDate(hostId: string, id: string): Promise<void> {
    const existing = await availabilityRepository.findUnavailableDateById(id);
    if (!existing) {
      throw new NotFoundError("Unavailable date not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot delete this unavailable date");
    }
    await availabilityRepository.deleteUnavailableDate(id);
    await invalidateAvailabilityCache(hostId, existing.date);
  },

  async getAvailableSlotsForPublic(params: {
    username: string;
    appointmentTypeId: string;
    date: string;
  }): Promise<AvailabilitySlotsResponse> {
    const profile = await userService.getPublicProfileByUsername(params.username);
    const appointmentType = await appointmentTypeRepository.findById(
      params.appointmentTypeId
    );

    if (
      !appointmentType ||
      appointmentType.hostId !== profile.userId ||
      !appointmentType.isActive
    ) {
      throw new NotFoundError("Active appointment type not found for this host");
    }

    const targetDt = DateTime.fromFormat(params.date, "yyyy-MM-dd", {
      zone: profile.timeZone,
    });
    if (!targetDt.isValid) {
      throw new ValidationError("Invalid date format; expected YYYY-MM-DD");
    }

    const cacheKey = valkeyKeys.availability(
      profile.userId,
      params.date,
      appointmentType.id
    );
    const cached = await getCachedJson<AvailabilitySlotsResponse>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const { rules, breaks, unavailableDates } =
      await availabilityRepository.getHostConfig(profile.userId);

    // Luxon weekday: 1 = Mon .. 7 = Sun -> convert Sunday (7) to 0
    const dayOfWeek = targetDt.weekday === 7 ? 0 : targetDt.weekday;
    const rule = rules.find((r) => r.dayOfWeek === dayOfWeek) ?? null;
    const dayBreaks = breaks.filter((b) => b.dayOfWeek === dayOfWeek);
    const isUnavailableDate = unavailableDates.some(
      (u) => u.date === params.date
    );

    // Pad range by 1 day on both ends to account for buffer & timezone shifts
    const rangeStartUtc = targetDt
      .startOf("day")
      .minus({ days: 1 })
      .toUTC()
      .toJSDate();
    const rangeEndUtc = targetDt
      .endOf("day")
      .plus({ days: 1 })
      .toUTC()
      .toJSDate();

    const existingBookings =
      await availabilityRepository.findActiveBookingsInRange(
        profile.userId,
        rangeStartUtc,
        rangeEndUtc
      );

    const slots = calculateAvailableSlots({
      date: params.date,
      hostTimeZone: profile.timeZone,
      durationMinutes: appointmentType.durationMinutes,
      bufferMinutes: profile.bufferMinutes,
      minNoticeMinutes: profile.minNoticeMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
      rule: rule
        ? {
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          }
        : null,
      breaks: dayBreaks.map((b) => ({
        startTime: b.startTime,
        endTime: b.endTime,
      })),
      isUnavailableDate,
      existingBookings,
    });

    const response: AvailabilitySlotsResponse = {
      date: params.date,
      hostTimeZone: profile.timeZone,
      appointmentTypeId: appointmentType.id,
      durationMinutes: appointmentType.durationMinutes,
      slots,
      cached: false,
    };

    await setCachedJson(cacheKey, response, VALKEY_TTL.AVAILABILITY_SECONDS);
    return response;
  },
};
