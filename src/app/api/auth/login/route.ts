import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { loginSchema } from "@/modules/auth/auth.schema";
import { handleApiError, ok } from "@/shared/utils/api-response";
import { checkRateLimit } from "@/infrastructure/valkey/rate-limit";
import { getClientIp } from "@/shared/utils/request-ip";

export async function POST(req: NextRequest) {
  try {
    await checkRateLimit("auth-login", getClientIp(req), 20, 60);
    const body = await req.json();
    const input = loginSchema.parse(body);
    const host = await authService.login(input);
    return ok({ user: host });
  } catch (error) {
    return handleApiError(error, "auth.login");
  }
}
