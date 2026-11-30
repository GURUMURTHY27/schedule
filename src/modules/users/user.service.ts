import { userRepository } from "./user.repository";
import type { UpdateProfileInput } from "./user.schema";
import type { HostProfileDetails, PublicHostProfile } from "./user.types";
import { ConflictError, NotFoundError } from "@/shared/errors/app-error";
import {
  VALKEY_TTL,
  getCachedJson,
  invalidateAvailabilityCache,
  invalidateProfileCache,
  setCachedJson,
  valkeyKeys,
} from "@/infrastructure/valkey/cache";

export const userService = {
  async getPublicProfileByUsername(
    username: string
  ): Promise<PublicHostProfile> {
    const normalized = username.toLowerCase();
    const cacheKey = valkeyKeys.profileByUsername(normalized);
    const cached = await getCachedJson<PublicHostProfile>(cacheKey);
    if (cached) {
      return cached;
    }

    const profile = await userRepository.findProfileByUsername(normalized);
    if (!profile) {
      throw new NotFoundError(`Host "${username}" not found`);
    }

    const dto: PublicHostProfile = {
      userId: profile.userId,
      username: profile.username,
      fullName: profile.fullName,
      profileImage: profile.profileImage,
      bio: profile.bio,
      timeZone: profile.timeZone,
      bufferMinutes: profile.bufferMinutes,
      minNoticeMinutes: profile.minNoticeMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
    };

    await setCachedJson(cacheKey, dto, VALKEY_TTL.PROFILE_SECONDS);
    return dto;
  },

  async getHostProfile(userId: string): Promise<HostProfileDetails> {
    const user = await userRepository.findById(userId);
    if (!user || !user.profile) {
      throw new NotFoundError("Host profile not found");
    }

    return {
      userId: user.id,
      email: user.email,
      username: user.profile.username,
      fullName: user.profile.fullName,
      profileImage: user.profile.profileImage,
      bio: user.profile.bio,
      timeZone: user.profile.timeZone,
      bufferMinutes: user.profile.bufferMinutes,
      minNoticeMinutes: user.profile.minNoticeMinutes,
      maxAdvanceDays: user.profile.maxAdvanceDays,
      createdAt: user.profile.createdAt.toISOString(),
      updatedAt: user.profile.updatedAt.toISOString(),
    };
  },

  async updateHostProfile(
    userId: string,
    input: UpdateProfileInput
  ): Promise<HostProfileDetails> {
    const current = await userRepository.findById(userId);
    if (!current || !current.profile) {
      throw new NotFoundError("Host profile not found");
    }

    if (input.username !== current.profile.username) {
      const existing = await userRepository.findProfileByUsername(input.username);
      if (existing && existing.userId !== userId) {
        throw new ConflictError("That username is already taken");
      }
    }

    const updated = await userRepository.updateProfile(userId, input);

    await invalidateProfileCache(current.profile.username);
    await invalidateProfileCache(updated.username);
    if (current.profile.timeZone !== updated.timeZone) {
      await invalidateAvailabilityCache(userId);
    }

    return {
      userId: updated.userId,
      email: updated.user.email,
      username: updated.username,
      fullName: updated.fullName,
      profileImage: updated.profileImage,
      bio: updated.bio,
      timeZone: updated.timeZone,
      bufferMinutes: updated.bufferMinutes,
      minNoticeMinutes: updated.minNoticeMinutes,
      maxAdvanceDays: updated.maxAdvanceDays,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  },
};
