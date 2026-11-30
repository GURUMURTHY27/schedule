import { userRepository } from "@/modules/users/user.repository";
import { hashPassword, verifyPassword } from "./auth.password";
import {
  clearSessionCookie,
  getSessionPayload,
  setSessionCookie,
} from "./auth.session";
import type { LoginInput, RegisterInput } from "./auth.schema";
import type { AuthenticatedHost } from "./auth.types";
import {
  ConflictError,
  UnauthorizedError,
} from "@/shared/errors/app-error";

export const authService = {
  async register(input: RegisterInput): Promise<AuthenticatedHost> {
    const existingEmail = await userRepository.findByEmail(input.email);
    if (existingEmail) {
      throw new ConflictError("An account with this email already exists");
    }

    const existingUsername = await userRepository.findProfileByUsername(
      input.username
    );
    if (existingUsername) {
      throw new ConflictError("That booking username is already taken");
    }

    const passwordHash = await hashPassword(input.password);
    const user = await userRepository.createHostWithDefaults({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      username: input.username,
      timeZone: input.timeZone,
    });

    if (!user.profile) {
      throw new Error("Failed to create host profile");
    }

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      username: user.profile.username,
    });

    return {
      userId: user.id,
      email: user.email,
      username: user.profile.username,
      fullName: user.profile.fullName,
      timeZone: user.profile.timeZone,
    };
  },

  async login(input: LoginInput): Promise<AuthenticatedHost> {
    const user = await userRepository.findByEmail(input.email);
    if (!user || !user.profile) {
      throw new UnauthorizedError("Invalid email or password");
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password");
    }

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      username: user.profile.username,
    });

    return {
      userId: user.id,
      email: user.email,
      username: user.profile.username,
      fullName: user.profile.fullName,
      timeZone: user.profile.timeZone,
    };
  },

  async logout(): Promise<void> {
    await clearSessionCookie();
  },

  async getCurrentHost(): Promise<AuthenticatedHost | null> {
    const session = await getSessionPayload();
    if (!session) return null;

    const user = await userRepository.findById(session.userId);
    if (!user || !user.profile) return null;

    return {
      userId: user.id,
      email: user.email,
      username: user.profile.username,
      fullName: user.profile.fullName,
      timeZone: user.profile.timeZone,
    };
  },

  async requireAuthenticatedHost(): Promise<AuthenticatedHost> {
    const host = await this.getCurrentHost();
    if (!host) {
      throw new UnauthorizedError("Please sign in to continue");
    }
    return host;
  },
};
