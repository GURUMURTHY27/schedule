import { authService } from "@/modules/auth/auth.service";
import { appointmentTypeService } from "@/modules/appointments/appointment-type.service";
import { AppointmentsManager } from "@/components/dashboard/AppointmentsManager";

export const dynamic = "force-dynamic";

export default async function DashboardAppointmentsPage() {
  const host = await authService.requireAuthenticatedHost();
  const items = await appointmentTypeService.listForHost(host.userId);

  return <AppointmentsManager initialItems={items} />;
}
