import { NextRequest, NextResponse } from "next/server";
import { updateAppointment } from "@/lib/agenda/server";
import { authorizeAction } from "@/lib/station/authorize";
import { stationSign } from "@/lib/station/server";
import { agendaErrorResponse, overrideFromBody, requireAgendaSession } from "../helpers";

export const dynamic = "force-dynamic";

// Actualiza una cita: estatus (pending/confirmed/cancelled/no_show), horario,
// duración o notas. "completed" solo llega por el checkout (liga la venta).
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireAgendaSession("appointments.manage");
  if ("response" in guard) return guard.response;
  const { organizationId, session } = guard;
  const { id } = await ctx.params;

  try {
    const body = await req.json();
    const allowed = ["pending", "confirmed", "cancelled", "no_show", "completed"];
    if (body.status && !allowed.includes(String(body.status))) {
      return NextResponse.json({ ok: false, error: "Estatus inválido" }, { status: 400 });
    }
    let authorizedBy: string | null = null;
    if (body.status === "cancelled") {
      const auth = await authorizeAction(session, organizationId, "services.cancel", body.authorization);
      if ("response" in auth) return auth.response;
      authorizedBy = auth.actor?.userId ?? null;
    }
    // En una estación compartida firma quien opera (si ya autorizó un supervisor, con eso basta).
    if (!authorizedBy) {
      const signed = await stationSign(guard, "appointments.manage");
      if (signed) return signed;
    }
    const updated = await updateAppointment(organizationId, id, {
      status: body.status,
      startsAt: body.startsAt ? new Date(body.startsAt) : undefined,
      durationMin: body.durationMin !== undefined ? Number(body.durationMin) : undefined,
      notes: body.notes !== undefined ? String(body.notes) : undefined,
      employeeId: body.employeeId ? String(body.employeeId) : undefined,
      actorUserId: authorizedBy ?? session.user.id,
      override: overrideFromBody(session, body),
    });
    return NextResponse.json({ ok: true, appointment: updated });
  } catch (err) {
    return agendaErrorResponse(err);
  }
}
