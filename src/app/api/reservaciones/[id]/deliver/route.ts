import { NextRequest, NextResponse } from "next/server";
import { deliverReservation } from "@/lib/reservations/server";
import { reservationErrorResponse, requireReservationsSession } from "../../helpers";
import { stationSign } from "@/lib/station/server";

export const dynamic = "force-dynamic";

// Entrega el equipo al cliente (exige la revisión de entrega si es obligatoria).
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireReservationsSession("reservations.manage");
  if ("response" in guard) return guard.response;
  const signed = await stationSign(guard, "reservations.manage");
  if (signed) return signed;
  const { id } = await ctx.params;
  try {
    return NextResponse.json({ ok: true, ...(await deliverReservation(guard.organizationId, id, guard.session.user.id)) });
  } catch (err) {
    return reservationErrorResponse(err);
  }
}
