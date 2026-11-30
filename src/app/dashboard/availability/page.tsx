import { authService } from "@/modules/auth/auth.service";
import { availabilityService } from "@/modules/availability/availability.service";
import { AvailabilityManager } from "@/components/dashboard/AvailabilityManager";

export const dynamic = "force-dynamic";

export default async function DashboardAvailabilityPage() {
  const host = await authService.requireAuthenticatedHost();
  const config = await availabilityService.getHostConfig(host.userId);

  return <AvailabilityManager initialConfig={config} />;
}
