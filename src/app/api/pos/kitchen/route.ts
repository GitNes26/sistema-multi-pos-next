import { orderItemCounts } from "@/lib/db/counts";
import { NextResponse } from "next/server";
import { $Enums } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  assertPermission,
  PermissionDeniedError,
} from "@/lib/auth/server-permissions";
import { effectiveOrgId } from "@/lib/auth/org-context";
import {
  sendTicketToKitchen,
  cancelKitchenOrder,
  KitchenError,
} from "@/lib/pos/kitchen";
import type { KitchenLineInput } from "@/lib/pos/kitchen";
import { requirePosSession, resolveLocationId, getCashierContext } from "../helpers";
import { resolveLines } from "@/lib/tables/menu";
import { stationSign } from "@/lib/station/server";

export const dynamic = "force-dynamic";

/** Estados de una orden de cocina abierta (espejo de lib/pos/kitchen). */
const OPEN_KITCHEN_STATUSES: $Enums.OrderStatus[] = ["pending", "confirmed", "preparing", "ready"];

/**
 * GET /api/pos/kitchen?tableId=xxx — Orden de cocina abierta de la mesa
 * (número, estado y artículos) para la sección "Cocina" del ticket del POS:
 * el mesero consulta en qué punto está su envío sin abrir el KDS. Solo
 * lectura: no exige orders.manage (cualquier operador del POS la consulta).
 */
export async function GET(req: Request) {
  const guard = await requirePosSession();
  if ("response" in guard) return guard.response;
  const organizationId = effectiveOrgId(guard.session)!;

  const sp = new URL(req.url).searchParams;
  const tableId = sp.get("tableId");
  const orderId = sp.get("orderId");
  const full = sp.get("full") === "1";

  // Lista de cuentas abiertas (mesas y para llevar) para alternar entre ellas en el POS.
  if (sp.get("open") === "1") {
    const locationId = sp.get("locationId");
    const rows = await prisma.order.findMany({
      where: {
        organizationId,
        source: "pos",
        deliveryMethod: "pickup",
        status: { in: OPEN_KITCHEN_STATUSES },
        saleId: null,
        ...(locationId ? { locationId } : {}),
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        serviceType: true,
        total: true,
        createdAt: true,
        table: { select: { id: true, number: true, name: true } },
      },
    });
    const itemCounts = await orderItemCounts(rows.map((o) => o.id));
    // Carritos armados por los comensales desde el QR (aún sin enviar a cocina).
    const carts = await prisma.tableCart.findMany({
      where: { organizationId },
      select: { tableId: true, items: true, table: { select: { number: true, name: true, locationId: true } } },
    });
    const cartRows = [];
    for (const c of carts) {
      if (locationId && c.table.locationId && c.table.locationId !== locationId) continue;
      const lines = await resolveLines(organizationId, Array.isArray(c.items) ? (c.items as never[]) : []);
      if (!lines.length) continue;
      cartRows.push({
        tableId: c.tableId,
        number: c.table.number,
        name: c.table.name,
        count: lines.reduce((s, l) => s + l.quantity, 0),
        total: Math.round(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0) * 100) / 100,
      });
    }
    return NextResponse.json({
      ok: true,
      carts: cartRows,
      orders: rows.map((o) => ({
        id: o.id,
        orderNumber: Number(o.orderNumber),
        status: o.status,
        serviceType: o.serviceType,
        total: Number(o.total),
        items: itemCounts.get(o.id) ?? 0,
        createdAt: o.createdAt.toISOString(),
        table: o.table ? { id: o.table.id, number: o.table.number, name: o.table.name } : null,
      })),
    });
  }
  if (!tableId && !orderId) {
    return NextResponse.json({ ok: false, error: "Falta tableId u orderId" }, { status: 400 });
  }

  try {
    const order = await prisma.order.findFirst({
      where: {
        organizationId,
        ...(tableId ? { tableId } : { id: orderId! }),
        deliveryMethod: "pickup",
        status: { in: OPEN_KITCHEN_STATUSES },
        saleId: null,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        serviceType: true,
        createdAt: true,
        customerId: true,
        items: {
          select: {
            id: true,
            productId: true,
            variantId: true,
            productName: true,
            variantName: true,
            quantity: true,
            itemStatus: true,
            unitPrice: true,
            unitId: true,
            comment: true,
            guestName: true,
            selectedOptions: true,
            extraPrice: true,
            bulkQuantityDisplay: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    // Carrito QR de la mesa (si hay) para que el cajero lo vea y lo pase al ticket.
    let cart: Awaited<ReturnType<typeof resolveLines>> = [];
    if (tableId) {
      const row = await prisma.tableCart.findUnique({ where: { tableId } });
      if (row && row.organizationId === organizationId) cart = await resolveLines(organizationId, Array.isArray(row.items) ? (row.items as never[]) : []);
    }
    if (!order) return NextResponse.json({ ok: true, order: null, cart });
    return NextResponse.json({
      ok: true,
      cart,
      order: {
        id: order.id,
        orderNumber: Number(order.orderNumber),
        status: order.status,
        serviceType: order.serviceType,
        customerId: order.customerId,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((i) => ({
          id: i.id,
          productName: i.productName,
          variantName: i.variantName,
          quantity: Number(i.quantity),
          itemStatus: i.itemStatus,
          ...(full
            ? {
                productId: i.productId,
                variantId: i.variantId,
                unitPrice: Number(i.unitPrice),
                unitId: i.unitId,
                comment: i.comment,
                guestName: i.guestName,
                selectedOptions: i.selectedOptions,
                extraPrice: Number(i.extraPrice ?? 0),
                bulkQuantityDisplay: i.bulkQuantityDisplay,
              }
            : {}),
        })),
      },
    });
  } catch (err) {
    console.error("[pos/kitchen] GET", err);
    return NextResponse.json({ ok: false, error: "Error al consultar la orden" }, { status: 500 });
  }
}

/**
 * DELETE /api/pos/kitchen?orderId=xxx — Cancela la orden de cocina abierta de
 * una mesa sin cobrarla (pull-back del KDS cuando la mesa quedó libre sin
 * pasar por caja). Exige orders.manage, igual que el envío a cocina.
 */
export async function DELETE(req: Request) {
  const guard = await requirePosSession();
  if ("response" in guard) return guard.response;
  const signed = await stationSign(guard, "orders.manage");
  if (signed) return signed;
  const { session } = guard;
  const organizationId = effectiveOrgId(session)!;

  try {
    assertPermission(session, "orders.manage");
    const orderId = new URL(req.url).searchParams.get("orderId");
    if (!orderId) {
      return NextResponse.json({ ok: false, error: "Falta orderId" }, { status: 400 });
    }
    const { employeeId } = await getCashierContext(session.user.id, organizationId);
    const result = await cancelKitchenOrder(organizationId, orderId, {
      userId: session.user.id,
      employeeId,
    });
    if (!result) {
      return NextResponse.json({ ok: false, error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof KitchenError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    if (err instanceof PermissionDeniedError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 403 });
    }
    console.error("[pos/kitchen] DELETE", err);
    return NextResponse.json({ ok: false, error: "Error al cancelar la orden" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const guard = await requirePosSession();
  if ("response" in guard) return guard.response;
  const signed = await stationSign(guard, "orders.manage");
  if (signed) return signed;
  const { session } = guard;
  const organizationId = effectiveOrgId(session)!;

  // Operar pedidos (enviar a cocina) exige orders.manage: meseros, cajeros,
  // gerentes y owners lo tienen; roles sin él (cocina, repartidor) no.
  try {
    assertPermission(session, "orders.manage");
    const body = (await req.json()) as {
      tableId?: string | null;
      serviceType?: "dine_in" | "takeaway";
      orderId?: string | null;
      locationId?: string;
      customerId?: string | null;
      items?: KitchenLineInput[];
    };
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ ok: false, error: "Faltan los artículos a enviar" }, { status: 400 });
    }
    const locationId = await resolveLocationId(organizationId, body.locationId);
    const { employeeId } = await getCashierContext(session.user.id, organizationId);

    const result = await sendTicketToKitchen(
      organizationId,
      locationId,
      {
        tableId: body.tableId ?? null,
        serviceType: body.serviceType,
        orderId: body.orderId ?? null,
        customerId: body.customerId ?? null,
        items: body.items,
      },
      { userId: session.user.id, employeeId }
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof KitchenError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    if (err instanceof PermissionDeniedError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 403 });
    }
    console.error("[pos/kitchen]", err);
    return NextResponse.json({ ok: false, error: "Error al enviar a cocina" }, { status: 500 });
  }
}
