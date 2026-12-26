import { NextRequest, NextResponse } from "next/server";
import { updateReservation } from "@/lib/reservations/server";
import { authorizeAction } from "@/lib/station/authorize";
import { stationSign } from "@/lib/station/server";
import { prisma } from "@/lib/db";
import { reservationErrorResponse, requireReservationsSession } from "../helpers";

export const dynamic = "force-dynamic";

// Actualiza una reservación: estatus (pending/confirmed/cancelled), período o
// notas. Al reprogramar se re-valida la disponibilidad de unidades.
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireReservationsSession("reservations.manage");
  if ("response" in guard) return guard.response;
  const { organizationId, session } = guard;
  const { id } = await ctx.params;

  try {
    const body = await req.json();
    let authorizedBy: { userId: string; name: string } | null = null;
    if (body.status === "cancelled") {
      const auth = await authorizeAction(session, organizationId, "services.cancel", body.authorization);
      if ("response" in auth) return auth.response;
      authorizedBy = auth.actor;
    }
    // En una estación compartida firma quien opera (si ya autorizó un supervisor, con eso basta).
    if (!authorizedBy) {
      const signed = await stationSign(guard, "reservations.manage");
      if (signed) return signed;
    }
    const updated = await updateReservation(organizationId, id, {
      status: body.status ?? undefined,
      startsAt: body.startsAt ? new Date(body.startsAt) : undefined,
      endsAt: body.endsAt ? new Date(body.endsAt) : undefined,
      notes: body.notes !== undefined ? String(body.notes) : undefined,
    });
    if (body.status === "cancelled") {
      const userId = authorizedBy?.userId ?? session.user.id;
      const name = authorizedBy?.name ?? (await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } }))?.fullName ?? null;
      await prisma.reservationEvent.create({
        data: { organizationId, reservationId: id, type: "cancelled", detail: "Reservación cancelada", actorUserId: userId, actorName: name },
      });
    }
    return NextResponse.json({ ok: true, reservation: updated });
  } catch (err) {
    return reservationErrorResponse(err);
  }
}
// Historial de la reservación: cambios de artículos y cancelación.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireReservationsSession("reservations.view");
  if ("response" in guard) return guard.response;
  const { id } = await ctx.params;
  const events = await prisma.reservationEvent.findMany({
    where: { reservationId: id, organizationId: guard.organizationId },
    orderBy: { createdAt: "desc" },
    select: { id: true, detail: true, actorName: true, createdAt: true },
    take: 50,
  });
  return NextResponse.json({ ok: true, events });
}
