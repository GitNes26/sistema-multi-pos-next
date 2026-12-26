import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { hasPermission } from "@/lib/auth/permissions";
import { effectiveOrgId } from "@/lib/auth/org-context";
import { prisma } from "@/lib/db";
import { changeAppointmentService, AgendaError } from "@/lib/agenda/server";
import { changeReservationItems, ReservationError } from "@/lib/reservations/server";
import { changeServiceOrderItems, ServiceOrderError } from "@/lib/service-orders/server";
import { parseSaleSource } from "@/lib/pos/sale-source";
import { SALE_SOURCE_PERMISSION } from "@/lib/pos/sale-source-server";
import { authorizeAction } from "@/lib/station/authorize";

export const dynamic = "force-dynamic";

// POST { type, id, items: [{ variantId, quantity }], authorization? } — cambia lo que se va a cobrar.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  const organizationId = effectiveOrgId(session);
  if (session.user.scope === "portal" || !organizationId) return NextResponse.json({ ok: false, error: "Acceso denegado" }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const source = parseSaleSource(body);
  const items = Array.isArray(body.items)
    ? (body.items as { variantId?: unknown; quantity?: unknown }[]).map((i) => ({ variantId: String(i?.variantId ?? ""), quantity: Number(i?.quantity) }))
    : [];
  if (!source || !items.length || items.some((i) => !i.variantId || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 99)) {
    return NextResponse.json({ ok: false, error: "Revisa los servicios elegidos" }, { status: 400 });
  }
  if (!hasPermission(session, SALE_SOURCE_PERMISSION[source.type])) return NextResponse.json({ ok: false, error: "Sin permisos" }, { status: 403 });

  const auth = await authorizeAction(session, organizationId, "services.change_items", body.authorization);
  if ("response" in auth) return auth.response;
  // Mientras nadie tenga PIN, solo quien ya tiene el permiso en su cuenta puede cambiarlo.
  if (!auth.actor && !hasPermission(session, "services.change_items")) {
    return NextResponse.json({ ok: false, error: "Pide a un supervisor que configure su PIN para autorizar cambios" }, { status: 403 });
  }
  const actor = auth.actor ?? {
    userId: session.user.id,
    name: (await prisma.user.findUnique({ where: { id: session.user.id }, select: { fullName: true } }))?.fullName ?? "la cuenta",
  };

  try {
    if (source.type === "service_order") await changeServiceOrderItems(organizationId, source.id, items, actor);
    else if (source.type === "appointment") await changeAppointmentService(organizationId, source.id, items[0].variantId, actor);
    else await changeReservationItems(organizationId, source.id, items, actor);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ServiceOrderError || err instanceof AgendaError || err instanceof ReservationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    console.error("[service-changes]", err);
    return NextResponse.json({ ok: false, error: "No se pudo guardar el cambio" }, { status: 500 });
  }
}
