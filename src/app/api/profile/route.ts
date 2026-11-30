import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { userService } from "@/modules/users/user.service";
import { updateProfileSchema } from "@/modules/users/user.schema";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const host = await authService.requireAuthenticatedHost();
    const profile = await userService.getHostProfile(host.userId);
    return ok({ profile });
  } catch (error) {
    return handleApiError(error, "profile.get");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const body = await req.json();
    const input = updateProfileSchema.parse(body);
    const profile = await userService.updateHostProfile(host.userId, input);
    return ok({ profile });
  } catch (error) {
    return handleApiError(error, "profile.update");
  }
}
