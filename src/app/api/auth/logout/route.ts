import { authService } from "@/modules/auth/auth.service";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function POST() {
  try {
    await authService.logout();
    return ok({ loggedOut: true });
  } catch (error) {
    return handleApiError(error, "auth.logout");
  }
}
