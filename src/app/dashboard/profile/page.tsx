import { authService } from "@/modules/auth/auth.service";
import { userService } from "@/modules/users/user.service";
import { ProfileForm } from "@/components/dashboard/ProfileForm";

export const dynamic = "force-dynamic";

export default async function DashboardProfilePage() {
  const host = await authService.requireAuthenticatedHost();
  const profile = await userService.getHostProfile(host.userId);

  return <ProfileForm initialProfile={profile} />;
}
