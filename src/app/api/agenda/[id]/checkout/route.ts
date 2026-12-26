import { NextRequest, NextResponse } from "next/server";
import { parseServicePayments, parseTip } from "@/lib/payments/service-payment";
import { checkoutContext } from "@/lib/payments/checkout-context";
import { checkoutAppointment } from "@/lib/agenda/server";
import {
  agendaErrorResponse,
  requireAgendaSession,
  resolveAgendaEmployeeId,
} from "../../helpers";
import { stationSign } from "@/lib/station/server";

export const dynamic = "force-dynamic";

// Cobra la cita: crea la venta del servicio, la liga (saleId) y la marca
// como completada. Permiso: appointments.manage (el operador de la agenda).
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireAgendaSession("appointments.manage");
  if ("response" in guard) return guard.response;
  const signed = await stationSign(guard, "appointments.manage");
  if (signed) return signed;
  const { organizationId, session } = guard;
  const { id } = await ctx.params;

  try {
    const body = await req.json().catch(() => ({}));
    const payments = parseServicePayments(body);
    const tip = parseTip(body);
    if (tip === null) return NextResponse.json({ ok: false, error: "Propina inválida" }, { status: 400 });
    if (!payments) {
      return NextResponse.json({ ok: false, error: "Método de pago o monto inválido" }, { status: 400 });
    }
    const employeeId = await resolveAgendaEmployeeId(session.user.id, organizationId);
    const result = await checkoutAppointment(organizationId, id, payments, {
      userId: session.user.id,
      employeeId,
    }, tip);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return agendaErrorResponse(err);
  }
}

// Total a cobrar para mostrarlo en el modal de pago; no cambia nada.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireAgendaSession("appointments.manage");
  if ("response" in guard) return guard.response;
  const { id } = await ctx.params;
  try {
    const quote = await checkoutAppointment(guard.organizationId, id, null, { userId: guard.session.user.id, employeeId: null });
    const { total, ...who } = quote as { total: number; customerId?: string | null; locationId?: string | null };
    return NextResponse.json({ ok: true, total, ...(await checkoutContext(guard.organizationId, who)) });
  } catch (err) {
    return agendaErrorResponse(err);
  }
}
