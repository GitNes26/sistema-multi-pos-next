import { NextResponse } from "next/server";
import { effectiveOrgId } from "@/lib/auth/org-context";
import { checkoutContext } from "@/lib/payments/checkout-context";
import { PosError } from "@/lib/pos/errors";
import { parseSaleSource } from "@/lib/pos/sale-source";
import { loadSourcePlan, SALE_SOURCE_PERMISSION, sourceTicketLines } from "@/lib/pos/sale-source-server";
import { posCan, requirePosSession } from "../helpers";

export const dynamic = "force-dynamic";

// GET /api/pos/source?type=&id= — renglones de una orden, cita o renta para cobrarla en el POS. No cambia nada.
export async function GET(req: Request) {
  const guard = await requirePosSession();
  if ("response" in guard) return guard.response;
  const organizationId = effectiveOrgId(guard.session)!;
  const params = new URL(req.url).searchParams;
  const source = parseSaleSource({ type: params.get("type"), id: params.get("id") });
  if (!source) return NextResponse.json({ ok: false, error: "Cobro no reconocido" }, { status: 400 });
  if (!posCan(guard.session, SALE_SOURCE_PERMISSION[source.type])) {
    return NextResponse.json({ ok: false, error: "No tienes permiso para cobrar esto" }, { status: 403 });
  }
  try {
    const plan = await loadSourcePlan(organizationId, source);
    const [lines, context] = await Promise.all([
      sourceTicketLines(organizationId, plan),
      checkoutContext(organizationId, { customerId: plan.customerId, locationId: plan.locationId }),
    ]);
    return NextResponse.json({
      ok: true,
      label: plan.label,
      lines,
      customer: context.customer,
      locationId: plan.locationId,
      discount: plan.discount > 0 ? { label: plan.discountLabel, amount: plan.discount } : null,
    });
  } catch (err) {
    if (err instanceof PosError) return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    console.error("[pos/source]", err);
    return NextResponse.json({ ok: false, error: "No se pudo cargar el cobro" }, { status: 500 });
  }
}
