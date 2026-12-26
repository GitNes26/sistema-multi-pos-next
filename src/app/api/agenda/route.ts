import { NextRequest, NextResponse } from "next/server";
import { agendaErrorResponse, overrideFromBody, requireAgendaSession } from "./helpers";
import {
  createAppointment,
  sweepLateAppointments,
  getAgendaAppointments,
  getAgendaStaff,
  getBookableServices,
} from "@/lib/agenda/server";
import { stationSign } from "@/lib/station/server";

export const dynamic = "force-dynamic";

// Lista de citas en el rango [from, to) + personal con sus servicios.
export async function GET(req: NextRequest) {
  const guard = await requireAgendaSession("appointments.view");
  if ("response" in guard) return guard.response;
  const { organizationId } = guard;

  try {
    const fromRaw = req.nextUrl.searchParams.get("from");
    const toRaw = req.nextUrl.searchParams.get("to");
    const from = fromRaw ? new Date(fromRaw) : new Date();
    const to = toRaw ? new Date(toRaw) : new Date(from.getTime() + 86400000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) {
      return NextResponse.json({ ok: false, error: "Rango de fechas inválido" }, { status: 400 });
    }
    // Pierde las citas vencidas antes de listar, para que la agenda siempre esté al día.
    await sweepLateAppointments(organizationId).catch(() => 0);
    const [appointments, staff, services] = await Promise.all([
      getAgendaAppointments(organizationId, from, to),
      getAgendaStaff(organizationId),
      getBookableServices(organizationId),
    ]);
    return NextResponse.json({ ok: true, appointments, staff, services });
  } catch (err) {
    return agendaErrorResponse(err);
  }
}

// Crea una cita (pending). Valida personal → asignación → conflicto de horario.
export async function POST(req: NextRequest) {
  const guard = await requireAgendaSession("appointments.manage");
  if ("response" in guard) return guard.response;
  const signed = await stationSign(guard, "appointments.manage");
  if (signed) return signed;
  const { organizationId, session } = guard;

  try {
    const body = await req.json();
    const startsAt = new Date(body.startsAt);
    if (!body.customerId || !body.variantId || Number.isNaN(startsAt.getTime())) {
      return NextResponse.json(
        { ok: false, error: "Faltan datos: cliente, servicio y horario" },
        { status: 400 }
      );
    }
    const appointment = await createAppointment(organizationId, {
      customerId: String(body.customerId),
      employeeId: body.employeeId ? String(body.employeeId) : null,
      variantId: String(body.variantId),
      startsAt,
      durationMin: body.durationMin ? Number(body.durationMin) : undefined,
      notes: body.notes ? String(body.notes) : null,
      stationId: body.stationId ? String(body.stationId) : null,
      assetId: body.assetId ? String(body.assetId) : null,
      actorUserId: session.user.id,
      override: overrideFromBody(session, body),
    });
    return NextResponse.json({ ok: true, id: appointment.id }, { status: 201 });
  } catch (err) {
    return agendaErrorResponse(err);
  }
}