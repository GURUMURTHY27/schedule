import type { NextRequest } from "next/server";
import { authService } from "@/modules/auth/auth.service";
import { appointmentTypeService } from "@/modules/appointments/appointment-type.service";
import { updateAppointmentTypeSchema } from "@/modules/appointments/appointment-type.schema";
import { handleApiError, ok } from "@/shared/utils/api-response";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const { id } = await context.params;
    const appointmentType = await appointmentTypeService.getByIdForHost(
      id,
      host.userId
    );
    return ok({ appointmentType });
  } catch (error) {
    return handleApiError(error, "appointments.get");
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const { id } = await context.params;
    const body = await req.json();
    const input = updateAppointmentTypeSchema.parse(body);
    const appointmentType = await appointmentTypeService.update(
      id,
      host.userId,
      input
    );
    return ok({ appointmentType });
  } catch (error) {
    return handleApiError(error, "appointments.update");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await authService.requireAuthenticatedHost();
    const { id } = await context.params;
    await appointmentTypeService.remove(id, host.userId);
    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error, "appointments.delete");
  }
}
