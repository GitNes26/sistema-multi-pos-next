import { NextResponse } from "next/server";
import { friendlyServerError } from "@/lib/errors/friendly";
import { StockShortageError } from "@/lib/inventory/stock-errors";
import { createSale, PosError } from "@/lib/pos/server";
import { effectiveOrgId } from "@/lib/auth/org-context";
import { prisma } from "@/lib/db";
import {
  requirePosSession,
  posCan,
  resolveLocationId,
  getCashierContext,
} from "../helpers";
import type { PosSalePayload } from "@/types/pos";
import { loyaltyTicketLines } from "@/lib/loyalty/server";
import { warrantyTicketLegends } from "@/lib/warranty/server";
import { parseSaleSource, sourceCoverageError } from "@/lib/pos/sale-source";
import { loadSourcePlan, SALE_SOURCE_PERMISSION } from "@/lib/pos/sale-source-server";
import type { SourcePlan } from "@/lib/pos/sale-source-plan";
import { resolveOperator } from "@/lib/station/server";
import { attachPointPaymentToSale, claimPointPayment, releasePointPaymentClaim } from "@/lib/payments/server";
import { stationSign } from "@/lib/station/server";

export async function POST(req: Request) {
  const guard = await requirePosSession();
  if ("response" in guard) return guard.response;
  const signed = await stationSign(guard, "pos.use");
  if (signed) return signed;
  const { session } = guard;
  const organizationId = effectiveOrgId(session)!;

  try {
    const body = (await req.json()) as { locationId?: string; payload: PosSalePayload; source?: unknown };
    const source = body.source === undefined || body.source === null ? null : parseSaleSource(body.source);
    if (body.source && !source) return NextResponse.json({ ok: false, error: "Cobro no reconocido" }, { status: 400 });

    // Canjear recompensas o garantías exige su permiso (rol ∩ plan), también en el servidor.
    if (body.payload.discounts?.some((d) => d.loyaltyProgramId) && !posCan(session, "loyalty.redeem")) {
      return NextResponse.json({ ok: false, error: "No tienes permiso para canjear recompensas de fidelidad" }, { status: 403 });
    }
    if (body.payload.discounts?.some((d) => d.warrantyRuleId) && !posCan(session, "warranties.redeem")) {
      return NextResponse.json({ ok: false, error: "No tienes permiso para aplicar garantías de servicio" }, { status: 403 });
    }
    // Guard: validar que haya una sesión de caja abierta
    if (!body.payload.cashSessionId) {
      return NextResponse.json(
        { ok: false, error: "No hay sesión de caja abierta. Abre la caja antes de realizar ventas." },
        { status: 400 }
      );
    }
    const openSession = await prisma.cashSession.findFirst({
      where: {
        id: body.payload.cashSessionId,
        organizationId,
        status: "open",
      },
      select: { id: true },
    });
    if (!openSession) {
      return NextResponse.json(
        { ok: false, error: "La sesión de caja no está abierta. Abre la caja antes de realizar ventas." },
        { status: 400 }
      );
    }

    const locationId = await resolveLocationId(organizationId, body.locationId);

    // Orden, cita o renta cobrada en este ticket: se valida antes de tocar pagos o ventas.
    let sellerId = session.user.id;
    let plan: SourcePlan | null = null;
    if (source) {
      const permission = SALE_SOURCE_PERMISSION[source.type];
      if (!posCan(session, permission)) return NextResponse.json({ ok: false, error: "No tienes permiso para cobrar esto" }, { status: 403 });
      // En una estación compartida el cobro de una orden lo firma un empleado, igual que en su tablero.
      if (source.type === "service_order") {
        const actor = await resolveOperator(session as unknown as Parameters<typeof resolveOperator>[0], organizationId, permission);
        if ("response" in actor) return actor.response;
        sellerId = actor.operator.userId;
      }
      plan = await loadSourcePlan(organizationId, source);
      if (plan.locationId && plan.locationId !== locationId) {
        return NextResponse.json({ ok: false, error: "Esto es de otra sucursal: cóbralo desde su módulo" }, { status: 409 });
      }
      const problem = sourceCoverageError(plan, body.payload);
      if (problem) return NextResponse.json({ ok: false, error: problem }, { status: 409 });
    }
    const pointReferences = await Promise.all(
      body.payload.payments
        .filter((payment) => payment.reference?.startsWith("mp_point:"))
        .map((payment) => claimPointPayment(organizationId, payment.reference!, payment.amount))
    );
    let sale;
    let claimed = false;
    try {
      // Apartar el cobro antes de vender evita que dos cajas lo cobren.
      if (plan) {
        await plan.claim(sellerId);
        claimed = true;
      }
      sale = await createSale(organizationId, locationId, body.payload, {
        userId: sellerId,
        employeeId: (await getCashierContext(sellerId, organizationId)).employeeId,
      });
    } catch (error) {
      if (claimed) await plan?.release();
      await Promise.all(pointReferences.filter((id): id is string => Boolean(id)).map(releasePointPaymentClaim));
      throw error;
    }
    // La venta ya existe: si ligarla falla no se le puede decir al cajero que no se cobró.
    await plan?.finish(sale, sellerId).catch((error) => console.error("[pos/sales] no se ligó el origen", source, sale.id, error));
    for (const intentId of pointReferences) {
      if (intentId) await attachPointPaymentToSale(intentId, sale.id);
    }
    // Leyendas del ticket (membresía vigente, recompensas, garantía): no deben frenar el cobro si fallan.
    const legends = await Promise.all([
      loyaltyTicketLines(organizationId, sale.id),
      warrantyTicketLegends(organizationId, body.payload.items.map((i) => ({ productId: i.productId }))),
    ]).then((groups) => groups.flat()).catch(() => [] as string[]);
    return NextResponse.json({ ok: true, sale: { ...sale, legends } });
  } catch (err) {
    if (err instanceof StockShortageError) {
      return NextResponse.json({ ok: false, error: err.message, code: err.code, shortages: err.shortages }, { status: err.status });
    }
    if (err instanceof PosError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    if (err instanceof Error && /Point|Mercado Pago/i.test(err.message)) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 409 });
    }
    const friendly = friendlyServerError(err, "guardar la venta", "Tu ticket sigue aquí y no se cobró nada.");
    console.error("[pos/sales]", friendly.code, err);
    return NextResponse.json({ ok: false, error: friendly.message, code: friendly.code }, { status: friendly.status });
  }
}
