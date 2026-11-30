import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { appointmentTypeService } from "@/modules/appointments/appointment-type.service";
import { createAppointmentTypeSchema } from "@/modules/appointments/appointment-type.schema";
import { created, handleApiError, ok } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const host = await authService.requireAuthenticatedHost();
    const appointmentTypes = await appointmentTypeService.listForHost(
      host.userId
    );
    return ok({ appointmentTypes });
  } catch (error) {
    return handleApiError(error, "appointments.list");
  }
}

export async function POST(req: NextRequest) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const body = await req.json();
    const input = createAppointmentTypeSchema.parse(body);
    const appointmentType = await appointmentTypeService.create(
      host.userId,
      input
    );
    return created({ appointmentType });
  } catch (error) {
    return handleApiError(error, "appointments.create");
  }
}
