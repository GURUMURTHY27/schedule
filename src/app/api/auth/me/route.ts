import { authService } from "@/modules/auth/auth.service";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const user = await authService.requireAuthenticatedHost();
    return ok({ user });
  } catch (error) {
    return handleApiError(error, "auth.me");
  }
}
