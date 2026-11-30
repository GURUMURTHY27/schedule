import { redirect } from "next/navigation";
import { authService } from "@/modules/auth/auth.service";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const host = await authService.getCurrentHost();
  if (!host) {
    redirect("/login");
  }

  return <DashboardShell host={host}>{children}</DashboardShell>;
}
