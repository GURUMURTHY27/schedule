import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { registerSchema } from "@/modules/auth/auth.schema";
import { created, handleApiError } from "@/shared/utils/api-response";
import { checkRateLimit } from "@/infrastructure/valkey/rate-limit";
import { getClientIp } from "@/shared/utils/request-ip";

export async function POST(req: NextRequest) {
  try {
    await checkRateLimit("auth-register", getClientIp(req), 15, 60);
    const body = await req.json();
    const input = registerSchema.parse(body);
    const host = await authService.register(input);
    return created({ user: host });
  } catch (error) {
    return handleApiError(error, "auth.register");
  }
}
