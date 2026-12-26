import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { payOrderInStore } from "@/lib/orders/server";
import { checkoutContext } from "@/lib/payments/checkout-context";
import { parseServicePayments, parseTip } from "@/lib/payments/service-payment";
import { ordersGuard, ordersErrorResponse } from "../../guard";
import { stationSign } from "@/lib/station/server";

/** Datos para el modal de pago (total, cliente, propinas y transferencia); no cambia nada. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await ordersGuard("orders.manage");
  if (guard instanceof NextResponse) return guard;
  const { id } = await params;

  try {
    const order = await prisma.order.findFirst({
      where: { id, organizationId: guard.organizationId },
      select: { total: true, subtotal: true, customerId: true, locationId: true },
    });
    if (!order) return NextResponse.json({ ok: false, error: "Pedido no encontrado" }, { status: 404 });
    return NextResponse.json({
      ok: true,
      total: Number(order.total),
      tipBase: Number(order.subtotal),
      ...(await checkoutContext(guard.organizationId, order)),
    });
  } catch (err) {
    return ordersErrorResponse(err);
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await ordersGuard("orders.manage");
  if (guard instanceof NextResponse) return guard;
  const signed = await stationSign(guard, "orders.manage");
  if (signed) return signed;
  const { id } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const payments = parseServicePayments(body);
    const tip = parseTip(body);
    if (!payments || tip === null) {
      return NextResponse.json({ ok: false, error: "Método de pago o monto inválido" }, { status: 400 });
    }
    const employee = await prisma.employee.findFirst({ where: { userId: guard.userId, organizationId: guard.organizationId }, select: { id: true } });
    const detail = await payOrderInStore(
      guard.organizationId,
      id,
      { payments, tip },
      { userId: guard.userId, employeeId: employee?.id ?? null }
    );
    return NextResponse.json({ ok: true, order: detail });
  } catch (err) {
    return ordersErrorResponse(err);
  }
}
