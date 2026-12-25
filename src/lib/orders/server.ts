import { orderItemCounts } from "@/lib/db/counts";
import { prisma } from "@/lib/db";
import { recordOrderSale } from "@/lib/orders/sale";
import { isFeatureEnabled } from "@/lib/features";
import { PosError } from "@/lib/pos/errors";
import { settlePayments, type ServicePaymentEntry } from "@/lib/payments/service-payment";
import type { $Enums, Prisma } from "@prisma/client";
import crypto from "crypto";
import { notifyOrderEvent } from "@/lib/notifications/events";
import { broadcastOrderStatus } from "@/lib/portal/live";
import { broadcastKdsUpdate } from "@/lib/kds/live";
import { announceOrderChange } from "@/lib/orders/live";
import { persistNotification } from "@/lib/notifications/helpers";

// FASE 12 — Servidor de pedidos (admin): listado, detalle, estados, preparación.

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "in_transit",
  "at_destination",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Estados que mantienen el pedido "activo" para el monitoreo (12.4). */
export const ACTIVE_STATUSES: OrderStatus[] = ["pending", "confirmed", "preparing", "ready", "in_transit", "at_destination", "delivered"];

/** Estados que el tablero de cocina (KDS) considera abiertos. */
const KDS_OPEN_STATUSES = new Set<string>(["pending", "confirmed", "preparing"]);

const toNum = (v: Prisma.Decimal | number | string | null): number =>
  v == null ? 0 : Number(v);

export interface OrderListFilters {
  page?: number;
  pageSize?: number;
  status?: string | null;
  deliveryMethod?: string | null;
  locationId?: string | null;
  search?: string | null;
  from?: string | null;
  to?: string | null;
  active?: boolean;
}

export interface OrderRow {
  id: string;
  orderNumber: number;
  status: string;
  deliveryMethod: string;
  customerName: string | null;
  locationName: string | null;
  /** Dirección de entrega (delivery) para la cola del repartidor. */
  address: string | null;
  itemsCount: number;
  total: number;
  createdAt: string;
  /** Repartidor asignado (pedidos a domicilio). */
  driverEmployeeId: string | null;
  driverName: string | null;
  driverAccepted: boolean;
}

export async function getOrderReportCounts(organizationId: string) {
  const rows = await prisma.order.groupBy({
    by: ["status"],
    where: { organizationId, source: "portal" },
    _count: { _all: true },
  });
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.status] = r._count._all;
  return counts;
}

export async function listOrders(
  organizationId: string,
  f: OrderListFilters = {}
): Promise<{ rows: OrderRow[]; total: number; counts: Record<string, number> }> {
  const page = Math.max(1, f.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, f.pageSize ?? 25));

  // Pedidos = lo que llega del portal. Las comandas del POS (mesa / para llevar) viven en cocina.
  const where: Prisma.OrderWhereInput = { organizationId, source: "portal" };
  if (f.status) where.status = f.status as $Enums.OrderStatus;
  if (f.active) where.status = { in: ACTIVE_STATUSES as $Enums.OrderStatus[] };
  if (f.deliveryMethod) where.deliveryMethod = f.deliveryMethod as $Enums.DeliveryMethod;
  if (f.locationId) where.locationId = f.locationId;
  if (f.search) {
    const q = f.search.trim();
    where.OR = q.match(/^\d+$/)
      ? [{ orderNumber: BigInt(q) }]
      : [{ customer: { fullName: { contains: q } } }, { notes: { contains: q } }];
  }
  if (f.from || f.to) {
    where.createdAt = {
      ...(f.from ? { gte: new Date(`${f.from}T00:00:00`) } : {}),
      ...(f.to ? { lte: new Date(`${f.to}T23:59:59.999`) } : {}),
    };
  }

  const [rows, total, counts] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        customer: { select: { fullName: true } },
        location: { select: { name: true } },
        driver: { select: { fullName: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.order.count({ where }),
    getOrderReportCounts(organizationId),
  ]);

  const itemCounts = await orderItemCounts(rows.map((o) => o.id));

  return {      rows: rows.map((o) => ({
        id: o.id,
        orderNumber: Number(o.orderNumber),
        status: o.status,
        deliveryMethod: o.deliveryMethod,
        customerName: o.customer?.fullName ?? null,
        locationName: o.location?.name ?? null,
        address: o.address,
        itemsCount: itemCounts.get(o.id) ?? 0,
        total: toNum(o.total),
        createdAt: o.createdAt.toISOString(),
        driverEmployeeId: o.driverEmployeeId,
        driverName: o.driver?.fullName ?? null,
        driverAccepted: o.driverAcceptedAt != null,
      })),
    total,
    counts,
  };
}

export interface OrderDetailInput {
  id: string;
}

export interface OrderDetail {
  id: string;
  orderNumber: number;
  status: string;
  deliveryMethod: string;
  address: string | null;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  tip: number;
  pointsValue: number;
  total: number;
  notes: string | null;
  customerName: string | null;
  customerPhone: string | null;
  locationName: string | null;
  /** Destino de la entrega y sucursal de salida (mapa del repartidor). */
  latitude: number | null;
  longitude: number | null;
  locationLatitude: number | null;
  locationLongitude: number | null;
  locationAddress: string | null;
  locationPhone: string | null;
  /** Número de mesa (food_service/hybrid) para el panel de cocina en el POS. */
  tableNumber: number | null;
  saleId: string | null;
  /** Mesa: se cobra en el POS, no genera venta por pedido. */
  isTableOrder: boolean;
  isPaid: boolean;
  paymentMethod: string | null;
  paymentReference: string | null;
  createdAt: string;
  updatedAt: string;
  /** Repartidor: quien lleva el pedido a domicilio (null = sin asignar). */
  driver: { employeeId: string; name: string; assignedAt: string | null; acceptedAt: string | null } | null;
  items: {
    id: string;
    productName: string;
    variantName: string | null;
    quantity: number;
    unitName: string | null;
    unitPrice: number;
    lineTotal: number;
    bulkQuantityDisplay: string | null;
    comment: string | null;
    guestName: string | null;
  }[];
  history: {
    id: string;
    status: string;
    employeeName: string | null;
    notes: string | null;
    createdAt: string;
  }[];
}

export async function getOrderDetail(organizationId: string, id: string): Promise<OrderDetail | null> {
  const order = await prisma.order.findFirst({
    where: { id, organizationId },
    include: {
      customer: { select: { fullName: true, phone: true } },
      location: { select: { name: true, latitude: true, longitude: true, address: true, phone: true } },
      table: { select: { number: true } },
      driver: { select: { id: true, fullName: true } },
      items: {
        include: { unit: { select: { name: true } } },
        orderBy: { createdAt: "asc" },
      },
      statusHistory: {
        include: { employee: { select: { fullName: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!order) return null;

  return {
    id: order.id,
    orderNumber: Number(order.orderNumber),
    status: order.status,
    deliveryMethod: order.deliveryMethod,
    address: order.address ?? null,
    subtotal: toNum(order.subtotal),
    discount: toNum(order.discount),
    deliveryFee: toNum(order.deliveryFee),
    tip: toNum(order.tip),
    pointsValue: toNum(order.pointsValue),
    total: toNum(order.total),
    notes: order.notes,
    customerName: order.customer?.fullName ?? null,
    customerPhone: order.customer?.phone ?? null,
    locationName: order.location?.name ?? null,
    latitude: order.latitude != null ? Number(order.latitude) : null,
    longitude: order.longitude != null ? Number(order.longitude) : null,
    locationLatitude: order.location?.latitude != null ? Number(order.location.latitude) : null,
    locationLongitude: order.location?.longitude != null ? Number(order.location.longitude) : null,
    locationAddress: order.location?.address ?? null,
    locationPhone: order.location?.phone ?? null,
    tableNumber: order.table?.number ?? null,
    saleId: order.saleId,
    isTableOrder: order.tableId != null,
    isPaid: order.paidAt != null || order.saleId != null,
    paymentMethod: order.paymentMethod,
    paymentReference: order.paymentReference,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    driver: order.driver
      ? { employeeId: order.driver.id, name: order.driver.fullName, assignedAt: order.driverAssignedAt?.toISOString() ?? null, acceptedAt: order.driverAcceptedAt?.toISOString() ?? null }
      : null,
    items: order.items.map((i) => ({
      id: i.id,
      productName: i.productName,
      variantName: i.variantName,
      quantity: toNum(i.quantity),
      unitName: i.unit?.name ?? null,
      unitPrice: toNum(i.unitPrice),
      lineTotal: toNum(i.lineTotal),
      bulkQuantityDisplay: i.bulkQuantityDisplay,
      comment: i.comment,
      guestName: i.guestName,
    })),
    history: order.statusHistory.map((h) => ({
      id: h.id,
      status: h.status,
      employeeName: h.employee?.fullName ?? null,
      notes: h.notes,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export interface StatusCtx {
  userId?: string | null;
  employeeId?: string | null;
}

/**
 * Cambia el estado del pedido (12.2): registra en status_history con el empleado
 * y el timestamp, y emite la notificación SSE correspondiente (12.5).
 */
export async function updateOrderStatus(
  organizationId: string,
  id: string,
  status: string,
  ctx: StatusCtx,
  notes?: string
): Promise<OrderDetail | null> {
  if (!ORDER_STATUSES.includes(status as OrderStatus)) {
    throw new Error("Estado de pedido inválido");
  }

  const order = await prisma.$transaction(async (tx) => {
    const current = await tx.order.findFirst({ where: { id, organizationId }, include: { customer: { select: { userId: true } } } });
    if (!current) throw new Error("Pedido no encontrado");
    if (current.status === "cancelled" || current.status === "delivered") {
      throw new Error("El pedido ya no puede cambiar de estado");
    }

    // Validar transiciones válidas según tipo de entrega
    const isValid = isValidTransition(current.status, status, current.deliveryMethod);
    if (!isValid) {
      throw new Error(`Transición inválida: ${current.status} → ${status}`);
    }

    // A domicilio: nadie sale sin un repartidor responsable (seguimiento del reparto).
    if (status === "in_transit" && current.deliveryMethod === "delivery" && !current.driverEmployeeId) {
      throw new Error("Asigna un repartidor (o acepta la entrega) antes de enviar el pedido");
    }

    // Para recoger en sucursal: generar PIN + QR al quedar listo el pedido.
    const isPickupReady = current.deliveryMethod === "pickup" && status === "ready";

    await tx.order.update({
      where: { id },
      data: {
        status: status as $Enums.OrderStatus,
        ...(isPickupReady
          ? { deliveryPin: generatePin(), deliveryQrToken: crypto.randomUUID() }
          : {}),
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: id,
        status: status as $Enums.OrderStatus,
        employeeId: ctx.employeeId ?? null,
        userId: ctx.userId ?? null,
        notes: notes ?? null,
      },
    });
    return current;
  });

  // Entregado: el pedido se vuelve venta (inventario, caja, ticket).
  if (status === "delivered") await recordOrderSaleSafe(organizationId, id, ctx);

  // Notificación SSE (12.5) + tracking del portal (13.7).
  // Enviar notificación al cliente (userId del customer), no al admin
  const detail = await getOrderDetail(organizationId, id);
  if (detail) {
    await notifyOrderEvent(organizationId, order.locationId, { userId: order.customer?.userId ?? ctx.userId ?? null }, {
      id,
      orderNumber: detail.orderNumber,
      status: detail.status,
      customerName: detail.customerName,
      total: detail.total,
    });
    broadcastOrderStatus({
      orderId: id,
      orderNumber: detail.orderNumber,
      status: detail.status,
      updatedAt: detail.updatedAt,
    });
    // Espejo en el canal KDS: los estados dentro del tablero de cocina van como
    // order_updated; al salir de él (ready/in_transit/…/delivered/cancelled) el
    // tablero de cocina lo quita y el tablero de entregas refresca al vuelo.
    broadcastKdsUpdate(organizationId, {
      type: KDS_OPEN_STATUSES.has(detail.status) ? "order_updated" : "order_removed",
      orderId: id,
      orderNumber: detail.orderNumber,
      status: detail.status,
    });
  }
  return detail;
}

// ── Validación de transiciones ────────────────────────────────────────────────

const TRANSITIONS_PICKUP: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["delivered"],
  // in_transit y at_destination no aplican para pickup
};

const TRANSITIONS_DELIVERY: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["in_transit"],
  in_transit: ["at_destination"],
  at_destination: ["delivered"],
};

function isValidTransition(from: string, to: string, deliveryMethod: string): boolean {
  const map = deliveryMethod === "pickup" ? TRANSITIONS_PICKUP : TRANSITIONS_DELIVERY;
  return map[from]?.includes(to) ?? false;
}

// ── Confirmación de llegada del driver ────────────────────────────────────────

function generatePin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * El driver confirma que llegó al domicilio del cliente.
 * Genera PIN de 6 dígitos + token QR único.
 */
export async function confirmArrival(
  organizationId: string,
  orderId: string,
  ctx: StatusCtx
): Promise<OrderDetail | null> {
  const order = await prisma.$transaction(async (tx) => {
    const current = await tx.order.findFirst({ where: { id: orderId, organizationId } });
    if (!current) throw new Error("Pedido no encontrado");
    if (current.status !== "in_transit") {
      throw new Error("El pedido debe estar en tránsito para confirmar llegada");
    }

    const pin = generatePin();
    const qrToken = crypto.randomUUID();

    await tx.order.update({
      where: { id: orderId },
      data: {
        status: "at_destination",
        deliveryPin: pin,
        deliveryQrToken: qrToken,
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: "at_destination",
        employeeId: ctx.employeeId ?? null,
        userId: ctx.userId ?? null,
        notes: "Driver confirmó llegada al domicilio",
      },
    });
    return current;
  });

  const detail = await getOrderDetail(organizationId, orderId);
  if (detail) {
    await notifyOrderEvent(organizationId, order.locationId, ctx, {
      id: orderId,
      orderNumber: detail.orderNumber,
      status: "at_destination",
      customerName: detail.customerName,
      total: detail.total,
    });
    broadcastOrderStatus({
      orderId,
      orderNumber: detail.orderNumber,
      status: "at_destination",
      updatedAt: detail.updatedAt,
    });
    // Espejo KDS (ver updateOrderStatus): confirmArrival hace su propia
    // transacción y no pasa por updateOrderStatus, así que sin esto la
    // llegada nunca llegaría al tablero de entregas en vivo.
    broadcastKdsUpdate(organizationId, {
      type: "order_removed",
      orderId,
      orderNumber: detail.orderNumber,
      status: "at_destination",
    });
  }
  return detail;
}

// ── Confirmación de entrega con PIN/QR ────────────────────────────────────────

export interface ConfirmDeliveryResult {
  ok: boolean;
  order?: OrderDetail;
  error?: string;
}

/**
 * Confirma la entrega validando PIN o QR token.
 * Si el PIN/QR es válido, cambia el estado a "delivered".
 */
export async function confirmDelivery(
  organizationId: string,
  orderId: string,
  input: { pin?: string; qrToken?: string },
  ctx: StatusCtx = {}
): Promise<ConfirmDeliveryResult> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, organizationId },
    include: { customer: { select: { userId: true } } },
  });
  if (!order) return { ok: false, error: "Pedido no encontrado" };

  // Recogida: el PIN/QR se genera en "ready". Domicilio: en "at_destination".
  const expectedStatus =
    order.deliveryMethod === "pickup" ? "ready" : "at_destination";
  if (order.status !== expectedStatus) {
    return {
      ok: false,
      error:
        order.deliveryMethod === "pickup"
          ? "El pedido no está listo para recoger"
          : "El pedido no está en estado de entrega",
    };
  }

  // Validar PIN o QR
  if (input.pin) {
    if (order.deliveryPin !== input.pin) {
      return { ok: false, error: "PIN incorrecto" };
    }
  } else if (input.qrToken) {
    if (order.deliveryQrToken !== input.qrToken) {
      return { ok: false, error: "QR inválido" };
    }
  } else {
    return { ok: false, error: "Proporcione PIN o QR" };
  }

  // Entrega confirmada
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orderId },
      data: { status: "delivered", deliveryPin: null, deliveryQrToken: null },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: "delivered",
        notes: input.pin ? "Entrega confirmada con PIN" : "Entrega confirmada con QR",
      },
    });
  });
  await recordOrderSaleSafe(organizationId, orderId, ctx);

  const detail = await getOrderDetail(organizationId, orderId);
  if (detail) {
    await notifyOrderEvent(organizationId, order.locationId, { userId: order.customer?.userId ?? null }, {
      id: orderId,
      orderNumber: detail.orderNumber,
      status: "delivered",
      customerName: detail.customerName,
      total: detail.total,
    });
    broadcastOrderStatus({
      orderId,
      orderNumber: detail.orderNumber,
      status: "delivered",
      updatedAt: detail.updatedAt,
    });
    // Espejo KDS (ver updateOrderStatus): entregado salió del tablero de cocina.
    broadcastKdsUpdate(organizationId, {
      type: "order_removed",
      orderId,
      orderNumber: detail.orderNumber,
      status: "delivered",
    });
  }
  return { ok: true, order: detail! };
}

// ── Cobro en tienda ────────────────────────────────────────────────────────────

export interface PayOrderInStoreInput {
  payments: ServicePaymentEntry[];
  /** Propina adicional a la que ya traía el pedido. */
  tip?: number;
}

/**
 * Registra el cobro en tienda de un pedido pendiente de pago
 * (p. ej. "pagar al recoger"), con uno o varios métodos.
 */
export async function payOrderInStore(
  organizationId: string,
  orderId: string,
  input: PayOrderInStoreInput,
  ctx: StatusCtx = {}
): Promise<OrderDetail | null> {
  const order = await prisma.order.findFirst({ where: { id: orderId, organizationId } });
  if (!order) throw new Error("Pedido no encontrado");
  if (order.status === "cancelled" || order.status === "delivered") {
    throw new Error("El pedido ya no puede cobrarse");
  }
  if (order.paidAt || order.saleId) {
    throw new Error("El pedido ya está pagado");
  }

  const tip = input.tip ?? 0;
  if (tip > 0) {
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { businessMode: true } });
    if (!org || !isFeatureEnabled("tips", org.businessMode)) throw new PosError("Tu tipo de negocio no maneja propinas", 400);
  }
  const due = Math.round((Number(order.total) + tip) * 100) / 100;
  const settled = settlePayments(input.payments, due);
  if (!settled.ok) throw new PosError(settled.error, 400);

  const onCredit = settled.payments.filter((p) => p.method === "credit").reduce((s, p) => s + p.amount, 0);
  // Un pedido hecho a crédito ya cargó la cuenta al crearse: no se le carga dos veces.
  const creditCharge = order.paymentMethod === "credit" ? 0 : Math.round(onCredit * 100) / 100;
  // En el pedido queda el método principal; el detalle vive en los pagos de la venta.
  const main = [...settled.payments].sort((x, y) => Number(x.method === "credit") - Number(y.method === "credit") || y.amount - x.amount)[0];

  // El dinero entra a una caja: debe haber una abierta en la sucursal del
  // pedido (de preferencia la de quien cobra) para que cuadre el corte.
  const session =
    (ctx.userId
      ? await prisma.cashSession.findFirst({ where: { organizationId, status: "open", userId: ctx.userId, ...(order.locationId ? { locationId: order.locationId } : {}) }, select: { id: true } })
      : null) ??
    (await prisma.cashSession.findFirst({ where: { organizationId, status: "open", ...(order.locationId ? { locationId: order.locationId } : {}) }, select: { id: true } }))
  if (!session) throw new Error("Abre la caja de la sucursal del pedido para registrar el cobro");

  // Se reclama el cobro primero para que dos cajas no lo registren a la vez.
  const claimed = await prisma.order.updateMany({
    where: { id: orderId, organizationId, paidAt: null, saleId: null },
    data: {
      paidAt: new Date(),
      paymentMethod: main.method,
      paymentReference: main.reference ?? null,
      ...(tip > 0 ? { tip: { increment: tip }, total: { increment: tip } } : {}),
    },
  });
  if (claimed.count !== 1) throw new PosError("El pedido ya está pagado", 409);
  // Cobrado en tienda = venta en esa caja (ticket PED-, inventario y corte).
  try {
    await recordOrderSale(organizationId, orderId, { ...ctx, cashSessionId: session.id, payments: settled.payments, changeGiven: settled.changeGiven, creditCharge });
  } catch (err) {
    // Sin venta no hay cobro: el pedido vuelve a como estaba.
    await prisma.order.update({
      where: { id: orderId },
      data: { paidAt: null, paymentMethod: order.paymentMethod, paymentReference: order.paymentReference, tip: order.tip, total: order.total },
    });
    throw err;
  }
  void announceOrderChange(organizationId, orderId);

  return getOrderDetail(organizationId, orderId);
}

// ── Preparación (12.3) ────────────────────────────────────────────────────────

export interface PreparationItemRow {
  id: string;
  orderItemId: string;
  scanned: boolean;
  found: boolean;
  notes: string | null;
  productName: string;
  variantName: string | null;
  quantity: number;
  unitName: string | null;
  bulkQuantityDisplay: string | null;
  comment: string | null;
  /** Foto del producto o de su variante, para reconocerlo en el surtido. */
  imageUrl: string | null;
  /** Tópicos elegidos por el cliente (nombre de la opción y valores). */
  options: { name: string; value: string }[];
}

export interface PreparationView {
  id: string;
  orderId: string;
  status: string;
  orderNumber: number;
  employeeName: string | null;
  startedAt: string | null;
  completedAt: string | null;
  elapsedSeconds: number | null;
  generalNotes: string | null;
  items: PreparationItemRow[];
}

/** Foto y tópicos de una partida (para reconocerla al surtir). */
function prepItemExtras(oi: {
  selectedOptions: Prisma.JsonValue | null;
  product?: { imageUrl: string | null } | null;
  variant?: { imageUrl: string | null } | null;
}) {
  const options = (Array.isArray(oi.selectedOptions) ? (oi.selectedOptions as unknown[]) : []).flatMap((o) => {
    const opt = o as { optionName?: string; value?: string; values?: { value?: string }[] };
    const value = opt.values?.length ? opt.values.map((v) => v.value).filter(Boolean).join(", ") : opt.value ?? "";
    return value ? [{ name: opt.optionName ?? "", value }] : [];
  });
  return { imageUrl: oi.variant?.imageUrl ?? oi.product?.imageUrl ?? null, options };
}

export async function getPreparation(organizationId: string, orderId: string): Promise<PreparationView | null> {
  const prep = await prisma.orderPreparation.findFirst({
    where: { orderId, order: { organizationId } },
    include: {
      employee: { select: { fullName: true } },
      order: { select: { orderNumber: true, status: true } },
      items: {
        include: {
          orderItem: {
            include: {
              unit: { select: { name: true } },
              product: { select: { imageUrl: true } },
              variant: { select: { imageUrl: true } },
            },
          },
        },
      },
    },
  });
  if (!prep) return null;

  return {
    id: prep.id,
    orderId: prep.orderId,
    status: prep.order.status,
    orderNumber: Number(prep.order.orderNumber),
    employeeName: prep.employee?.fullName ?? null,
    startedAt: prep.startedAt?.toISOString() ?? null,
    completedAt: prep.completedAt?.toISOString() ?? null,
    elapsedSeconds: prep.elapsedSeconds ?? null,
    generalNotes: prep.generalNotes,
    items: prep.items.map((i) => ({
      id: i.id,
      orderItemId: i.orderItemId,
      scanned: i.scanned,
      found: i.found,
      notes: i.employeeNotes,
      productName: i.orderItem.productName,
      variantName: i.orderItem.variantName,
      quantity: toNum(i.orderItem.quantity),
      unitName: i.orderItem.unit?.name ?? null,
      bulkQuantityDisplay: i.orderItem.bulkQuantityDisplay,
      comment: i.orderItem.comment,
      ...prepItemExtras(i.orderItem),
    })),
  };
}

/** Confirma un pedido pendiente: pending → confirmed. */
export async function confirmOrder(
  organizationId: string,
  id: string,
  ctx: StatusCtx
): Promise<OrderDetail | null> {
  const order = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!order) throw new Error("Pedido no encontrado");
  if (order.status !== "pending") throw new Error("Solo se pueden confirmar pedidos pendientes");

  await updateOrderStatus(organizationId, id, "confirmed", ctx);
  return getOrderDetail(organizationId, id);
}

/** Marca un pedido como en camino: ready → in_transit (solo delivery). */
export async function startDelivery(
  organizationId: string,
  id: string,
  ctx: StatusCtx,
  notes?: string
): Promise<OrderDetail | null> {
  const order = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!order) throw new Error("Pedido no encontrado");
  if (order.deliveryMethod !== "delivery") throw new Error("Este pedido no es a domicilio");
  if (order.status !== "ready") throw new Error("El pedido debe estar listo para iniciar entrega");

  // Quien sale en camino sin asignación previa se queda como repartidor.
  if (!order.driverEmployeeId) {
    if (!ctx.employeeId) throw new Error("Asigna un repartidor antes de enviar el pedido");
    await assignDriver(organizationId, id, ctx.employeeId, { ...ctx, accept: true });
  } else if (order.driverEmployeeId !== ctx.employeeId && !order.driverAcceptedAt && ctx.employeeId) {
    // Lo tenía otro sin aceptar: quien lo lleva ahora lo toma.
    await assignDriver(organizationId, id, ctx.employeeId, { ...ctx, accept: true });
  }

  await updateOrderStatus(organizationId, id, "in_transit", ctx, notes);
  return getOrderDetail(organizationId, id);
}

/** Inicia la preparación: crea la sesión (empleado + startedAt) y el checklist. */
export async function startPreparation(
  organizationId: string,
  orderId: string,
  ctx: StatusCtx & { employeeName?: string | null }
): Promise<PreparationView> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, organizationId },
    include: { items: { select: { id: true } } },
  });
  if (!order) throw new Error("Pedido no encontrado");
  if (order.status === "cancelled") throw new Error("Un pedido cancelado no puede prepararse");
  if (order.status !== "confirmed") throw new Error("El pedido debe estar confirmado antes de prepararse");

  const existing = await prisma.orderPreparation.findUnique({ where: { orderId } });
  if (existing) return (await getPreparation(organizationId, orderId))!;

  await prisma.$transaction(async (tx) => {
    const created = await tx.orderPreparation.create({
      data: {
        orderId,
        employeeId: ctx.employeeId ?? null,
        startedAt: new Date(),
      },
    });
    await tx.orderPreparationItem.createMany({
      data: order.items.map((i) => ({ preparationId: created.id, orderItemId: i.id })),
    });
  });

  // Al iniciar preparación, el pedido pasa a "preparing".
  await updateOrderStatus(organizationId, orderId, "preparing", ctx);

  return (await getPreparation(organizationId, orderId))!;
}

/** Marca un item del checklist: escaneado / encontrado / notas (12.3). */
export async function setPreparationItem(
  organizationId: string,
  itemId: string,
  input: { found?: boolean; scanned?: boolean; notes?: string | null }
): Promise<PreparationItemRow> {
  const item = await prisma.orderPreparationItem.findFirst({
    where: { id: itemId, preparation: { order: { organizationId } } },
    include: { orderItem: { include: { unit: { select: { name: true } }, product: { select: { imageUrl: true } }, variant: { select: { imageUrl: true } } } } },
  });
  if (!item) throw new Error("Item de preparación no encontrado");

  const updated = await prisma.orderPreparationItem.update({
    where: { id: itemId },
    data: {
      ...(input.found !== undefined ? { found: input.found } : {}),
      ...(input.scanned !== undefined ? { scanned: input.scanned } : {}),
      ...(input.notes !== undefined ? { employeeNotes: input.notes ?? null } : {}),
    },
  });
  void announceOrderChange(organizationId, item.orderItem.orderId);

  return {
    id: updated.id,
    orderItemId: updated.orderItemId,
    scanned: updated.scanned,
    found: updated.found,
    notes: updated.employeeNotes,
    productName: item.orderItem.productName,
    variantName: item.orderItem.variantName,
    quantity: toNum(item.orderItem.quantity),
    unitName: item.orderItem.unit?.name ?? null,
    bulkQuantityDisplay: item.orderItem.bulkQuantityDisplay,
    comment: item.orderItem.comment,
    ...prepItemExtras(item.orderItem),
  };
}

/** Completa la preparación: pone completedAt + elapsedSeconds + notas (12.3). */
export async function completePreparation(
  organizationId: string,
  orderId: string,
  generalNotes?: string | null
): Promise<PreparationView> {
  const prep = await prisma.orderPreparation.findFirst({
    where: { orderId, order: { organizationId } },
  });
  if (!prep) throw new Error("Preparación no iniciada");

  const started = prep.startedAt ?? new Date();
  const elapsed = Math.round((Date.now() - started.getTime()) / 1000);

  await prisma.orderPreparation.update({
    where: { id: prep.id },
    data: { completedAt: new Date(), elapsedSeconds: elapsed, generalNotes: generalNotes ?? null },
  });
  void announceOrderChange(organizationId, orderId);

  return (await getPreparation(organizationId, orderId))!;
}

// ─── Delivery Policy ────────────────────────────────────────────────────────

export interface DeliveryPolicyData {
  id: string;
  organizationId?: string;
  branchId?: string;
  pickupEnabled: boolean;
  pickupMinAmount: number | null;
  pickupFee: number;
  pickupFeeEnabled: boolean;
  pickupSchedule: DaySchedule[] | null;
  deliveryEnabled: boolean;
  deliveryMinAmount: number | null;
  deliveryFee: number;
  deliveryFeeEnabled: boolean;
  deliveryFeeType: "fixed" | "per_km";
  deliveryFeePerKm: number;
  deliverySchedule: DaySchedule[] | null;
  deliveryRadiusKm: number | null;
  deliveryEstimatedMins: number | null;
}

import type { DaySchedule } from "@/lib/schedule";

export type { DaySchedule } from "@/lib/schedule";

export async function getDeliveryPolicy(organizationId: string): Promise<DeliveryPolicyData | null> {
  const p = await prisma.deliveryPolicy.findUnique({ where: { organizationId } });
  if (!p) return null;
  return {
    id: p.id,
    organizationId: p.organizationId,
    pickupEnabled: p.pickupEnabled,
    pickupMinAmount: toNum(p.pickupMinAmount) || null,
    pickupFee: toNum(p.pickupFee),
    pickupFeeEnabled: p.pickupFeeEnabled,
    pickupSchedule: p.pickupScheduleJson ? JSON.parse(p.pickupScheduleJson) : null,
    deliveryEnabled: p.deliveryEnabled,
    deliveryMinAmount: toNum(p.deliveryMinAmount) || null,
    deliveryFee: toNum(p.deliveryFee),
    deliveryFeeEnabled: p.deliveryFeeEnabled,
    deliveryFeeType: p.deliveryFeeType === "per_km" ? "per_km" : "fixed",
    deliveryFeePerKm: toNum(p.deliveryFeePerKm),
    deliverySchedule: p.deliveryScheduleJson ? JSON.parse(p.deliveryScheduleJson) : null,
    deliveryRadiusKm: toNum(p.deliveryRadiusKm) || null,
    deliveryEstimatedMins: p.deliveryEstimatedMins,
  };
}

export async function upsertDeliveryPolicy(
  organizationId: string,
  input: Partial<Omit<DeliveryPolicyData, "id" | "organizationId" | "branchId">>
): Promise<DeliveryPolicyData> {
  const data: Record<string, unknown> = {};
  if (input.pickupEnabled !== undefined) data.pickupEnabled = input.pickupEnabled;
  if (input.pickupMinAmount !== undefined) data.pickupMinAmount = input.pickupMinAmount;
  if (input.pickupFee !== undefined) data.pickupFee = input.pickupFee;
  if (input.pickupFeeEnabled !== undefined) data.pickupFeeEnabled = input.pickupFeeEnabled;
  if (input.pickupSchedule !== undefined) data.pickupScheduleJson = JSON.stringify(input.pickupSchedule);
  if (input.deliveryEnabled !== undefined) data.deliveryEnabled = input.deliveryEnabled;
  if (input.deliveryMinAmount !== undefined) data.deliveryMinAmount = input.deliveryMinAmount;
  if (input.deliveryFee !== undefined) data.deliveryFee = input.deliveryFee;
  if (input.deliveryFeeEnabled !== undefined) data.deliveryFeeEnabled = input.deliveryFeeEnabled;
  if (input.deliveryFeeType !== undefined) data.deliveryFeeType = input.deliveryFeeType === "per_km" ? "per_km" : "fixed";
  if (input.deliveryFeePerKm !== undefined) data.deliveryFeePerKm = input.deliveryFeePerKm;
  if (input.deliverySchedule !== undefined) data.deliveryScheduleJson = JSON.stringify(input.deliverySchedule);
  if (input.deliveryRadiusKm !== undefined) data.deliveryRadiusKm = input.deliveryRadiusKm;
  if (input.deliveryEstimatedMins !== undefined) data.deliveryEstimatedMins = input.deliveryEstimatedMins;

  const policy = await prisma.deliveryPolicy.upsert({
    where: { organizationId },
    create: { organizationId, ...data },
    update: data,
  });

  return {
    id: policy.id,
    organizationId: policy.organizationId,
    pickupEnabled: policy.pickupEnabled,
    pickupMinAmount: toNum(policy.pickupMinAmount) || null,
    pickupFee: toNum(policy.pickupFee),
    pickupFeeEnabled: policy.pickupFeeEnabled,
    pickupSchedule: policy.pickupScheduleJson ? JSON.parse(policy.pickupScheduleJson) : null,
    deliveryEnabled: policy.deliveryEnabled,
    deliveryMinAmount: toNum(policy.deliveryMinAmount) || null,
    deliveryFee: toNum(policy.deliveryFee),
    deliveryFeeEnabled: policy.deliveryFeeEnabled,
    deliveryFeeType: policy.deliveryFeeType === "per_km" ? "per_km" : "fixed",
    deliveryFeePerKm: toNum(policy.deliveryFeePerKm),
    deliverySchedule: policy.deliveryScheduleJson ? JSON.parse(policy.deliveryScheduleJson) : null,
    deliveryRadiusKm: toNum(policy.deliveryRadiusKm) || null,
    deliveryEstimatedMins: policy.deliveryEstimatedMins,
  };
}

export function calculateDeliveryFee(
  policy: DeliveryPolicyData | null,
  method: "pickup" | "delivery",
  subtotal: number,
  distanceKm?: number
): { fee: number; error?: string } {
  if (!policy) return { fee: 0 };

  if (method === "pickup") {
    if (!policy.pickupEnabled) return { fee: 0, error: "Recoger en sucursal no disponible" };
    if (policy.pickupMinAmount && subtotal < policy.pickupMinAmount) {
      return { fee: 0, error: `Monto mínimo para recoger: $${policy.pickupMinAmount}` };
    }
    if (policy.pickupFeeEnabled) return { fee: policy.pickupFee };
    return { fee: 0 };
  }

  if (!policy.deliveryEnabled) return { fee: 0, error: "Servicio a domicilio no disponible" };
  if (policy.deliveryMinAmount && subtotal < policy.deliveryMinAmount) {
    return { fee: 0, error: `Monto mínimo para domicilio: $${policy.deliveryMinAmount}` };
  }
  if (policy.deliveryFeeEnabled) {
    if (policy.deliveryFeeType === "per_km") {
      if (distanceKm == null || !Number.isFinite(distanceKm)) return { fee: 0, error: "Se necesita la ubicación para calcular el envío por kilómetro" };
      return { fee: Math.round(distanceKm * policy.deliveryFeePerKm * 100) / 100 };
    }
    return { fee: policy.deliveryFee };
  }
  return { fee: 0 };
}

// ─── Branch Delivery Policy (override por sucursal) ───

export async function getBranchDeliveryPolicy(branchId: string): Promise<DeliveryPolicyData | null> {
  const p = await prisma.branchDeliveryPolicy.findUnique({ where: { branchId } });
  if (!p) return null;
  return {
    id: p.id,
    branchId: p.branchId,
    pickupEnabled: p.pickupEnabled,
    pickupMinAmount: toNum(p.pickupMinAmount) || null,
    pickupFee: toNum(p.pickupFee),
    pickupFeeEnabled: p.pickupFeeEnabled,
    pickupSchedule: p.pickupScheduleJson ? JSON.parse(p.pickupScheduleJson) : null,
    deliveryEnabled: p.deliveryEnabled,
    deliveryMinAmount: toNum(p.deliveryMinAmount) || null,
    deliveryFee: toNum(p.deliveryFee),
    deliveryFeeEnabled: p.deliveryFeeEnabled,
    deliveryFeeType: p.deliveryFeeType === "per_km" ? "per_km" : "fixed",
    deliveryFeePerKm: toNum(p.deliveryFeePerKm),
    deliverySchedule: p.deliveryScheduleJson ? JSON.parse(p.deliveryScheduleJson) : null,
    deliveryRadiusKm: toNum(p.deliveryRadiusKm) || null,
    deliveryEstimatedMins: p.deliveryEstimatedMins,
  };
}

export async function getEffectiveDeliveryPolicy(
  organizationId: string,
  branchId?: string
): Promise<DeliveryPolicyData | null> {
  if (branchId) {
    const branch = await prisma.location.findFirst({
      where: { id: branchId, organizationId, isActive: true },
      select: { id: true },
    });
    if (branch) {
      const branchPolicy = await getBranchDeliveryPolicy(branch.id);
      if (branchPolicy) return branchPolicy;
    }
  }
  return getDeliveryPolicy(organizationId);
}

export async function upsertBranchDeliveryPolicy(
  branchId: string,
  input: Partial<Omit<DeliveryPolicyData, "id" | "organizationId" | "branchId">>
): Promise<DeliveryPolicyData> {
  const data: Record<string, unknown> = {};
  if (input.pickupEnabled !== undefined) data.pickupEnabled = input.pickupEnabled;
  if (input.pickupMinAmount !== undefined) data.pickupMinAmount = input.pickupMinAmount;
  if (input.pickupFee !== undefined) data.pickupFee = input.pickupFee;
  if (input.pickupFeeEnabled !== undefined) data.pickupFeeEnabled = input.pickupFeeEnabled;
  if (input.pickupSchedule !== undefined) data.pickupScheduleJson = JSON.stringify(input.pickupSchedule);
  if (input.deliveryEnabled !== undefined) data.deliveryEnabled = input.deliveryEnabled;
  if (input.deliveryMinAmount !== undefined) data.deliveryMinAmount = input.deliveryMinAmount;
  if (input.deliveryFee !== undefined) data.deliveryFee = input.deliveryFee;
  if (input.deliveryFeeEnabled !== undefined) data.deliveryFeeEnabled = input.deliveryFeeEnabled;
  if (input.deliveryFeeType !== undefined) data.deliveryFeeType = input.deliveryFeeType === "per_km" ? "per_km" : "fixed";
  if (input.deliveryFeePerKm !== undefined) data.deliveryFeePerKm = input.deliveryFeePerKm;
  if (input.deliverySchedule !== undefined) data.deliveryScheduleJson = JSON.stringify(input.deliverySchedule);
  if (input.deliveryRadiusKm !== undefined) data.deliveryRadiusKm = input.deliveryRadiusKm;
  if (input.deliveryEstimatedMins !== undefined) data.deliveryEstimatedMins = input.deliveryEstimatedMins;

  const policy = await prisma.branchDeliveryPolicy.upsert({
    where: { branchId },
    create: { branchId, ...data },
    update: data,
  });

  return {
    id: policy.id,
    branchId: policy.branchId,
    pickupEnabled: policy.pickupEnabled,
    pickupMinAmount: toNum(policy.pickupMinAmount) || null,
    pickupFee: toNum(policy.pickupFee),
    pickupFeeEnabled: policy.pickupFeeEnabled,
    pickupSchedule: policy.pickupScheduleJson ? JSON.parse(policy.pickupScheduleJson) : null,
    deliveryEnabled: policy.deliveryEnabled,
    deliveryMinAmount: toNum(policy.deliveryMinAmount) || null,
    deliveryFee: toNum(policy.deliveryFee),
    deliveryFeeEnabled: policy.deliveryFeeEnabled,
    deliveryFeeType: policy.deliveryFeeType === "per_km" ? "per_km" : "fixed",
    deliveryFeePerKm: toNum(policy.deliveryFeePerKm),
    deliverySchedule: policy.deliveryScheduleJson ? JSON.parse(policy.deliveryScheduleJson) : null,
    deliveryRadiusKm: toNum(policy.deliveryRadiusKm) || null,
    deliveryEstimatedMins: policy.deliveryEstimatedMins,
  };
}

export async function restoreBranchToCompanyPolicy(branchId: string): Promise<void> {
  await prisma.branchDeliveryPolicy.delete({ where: { branchId } }).catch((err) => {
    // Policy may not exist (already reset) — only log unexpected errors
    if (err?.code !== "P2025") console.error("[orders] restoreBranchToCompanyPolicy:", err);
  });
}

export function isScheduleOpen(
  schedule: DaySchedule[] | null,
  timezone: string = "America/Mexico_City"
): { open: boolean; nextOpen?: string } {
  if (!schedule || schedule.length === 0) return { open: true };

  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone,
  });
  const parts = formatter.formatToParts(now);
  const dayStr = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
  const minute = parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
  const currentMinutes = hour * 60 + minute;

  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const today = dayMap[dayStr] ?? 0;

  const todaySchedule = schedule.find((s) => s.day === today);
  if (!todaySchedule || !todaySchedule.enabled) return { open: false, nextOpen: "Cerrado hoy" };

  for (const slot of todaySchedule.slots) {
    const [openH, openM] = slot.open.split(":").map(Number);
    const [closeH, closeM] = slot.close.split(":").map(Number);
    const openMin = openH * 60 + openM;
    const closeMin = closeH * 60 + closeM;
    if (currentMinutes >= openMin && currentMinutes < closeMin) return { open: true };
  }
  const nextSlot = todaySchedule.slots.find((slot) => {
    const [openH, openM] = slot.open.split(":").map(Number);
    return currentMinutes < openH * 60 + openM;
  });
  return { open: false, nextOpen: `Abre a las ${nextSlot?.open ?? todaySchedule.slots[0]?.open ?? "09:00"}` };
}

/**
 * Registra la venta del pedido sin interrumpir la entrega si algo falla: el
 * pedido queda marcado "sin venta" y desde su detalle se puede reintentar.
 */
async function recordOrderSaleSafe(organizationId: string, orderId: string, ctx: StatusCtx) {
  try {
    await recordOrderSale(organizationId, orderId, ctx);
  } catch (err) {
    console.error("[orders] no se pudo registrar la venta del pedido", orderId, err);
  }
}

// ── Reparto: asignación y aceptación ──────────────────────────────────────────

export interface DriverOption {
  employeeId: string;
  name: string;
  position: string | null;
  /** Tiene el rol de repartidor (se ofrece primero). */
  isCourier: boolean;
  /** Pedidos a domicilio que lleva ahora. */
  activeOrders: number;
}

/** Empleados que pueden repartir: los de rol Repartidor primero, luego cualquiera. */
export async function listDriverOptions(organizationId: string): Promise<DriverOption[]> {
  const [employees, courierMemberships, loads] = await Promise.all([
    prisma.employee.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, userId: true, fullName: true, position: { select: { name: true } } },
      orderBy: { fullName: "asc" },
    }),
    prisma.membership.findMany({ where: { organizationId, roleId: { in: ["system-courier", "system-all-rounder"] } }, select: { userId: true } }),
    prisma.order.groupBy({
      by: ["driverEmployeeId"],
      where: { organizationId, driverEmployeeId: { not: null }, status: { in: ["ready", "in_transit", "at_destination"] } },
      _count: { _all: true },
    }),
  ]);
  const couriers = new Set(courierMemberships.map((m) => m.userId));
  const load = new Map(loads.map((l) => [l.driverEmployeeId, l._count._all]));
  return employees
    .map((e) => ({
      employeeId: e.id,
      name: e.fullName,
      position: e.position?.name ?? null,
      isCourier: couriers.has(e.userId),
      activeOrders: load.get(e.id) ?? 0,
    }))
    .sort((a, b) => Number(b.isCourier) - Number(a.isCourier) || a.activeOrders - b.activeOrders || a.name.localeCompare(b.name));
}

/**
 * Asigna el pedido a un empleado (o lo toma quien lo lleva con `accept`).
 * Queda en el historial y se avisa al repartidor asignado.
 */
export async function assignDriver(
  organizationId: string,
  id: string,
  employeeId: string,
  ctx: StatusCtx & { accept?: boolean }
): Promise<OrderDetail | null> {
  const [order, employee] = await Promise.all([
    prisma.order.findFirst({ where: { id, organizationId }, select: { id: true, status: true, deliveryMethod: true, orderNumber: true, locationId: true } }),
    prisma.employee.findFirst({ where: { id: employeeId, organizationId, isActive: true }, select: { id: true, userId: true, fullName: true } }),
  ]);
  if (!order) throw new Error("Pedido no encontrado");
  if (!employee) throw new Error("El empleado no está disponible");
  if (order.deliveryMethod !== "delivery") throw new Error("Solo los pedidos a domicilio llevan repartidor");
  if (!["ready", "in_transit", "at_destination"].includes(order.status)) {
    throw new Error("El repartidor se asigna cuando el pedido está listo o en camino");
  }
  const selfAssign = ctx.accept === true || ctx.employeeId === employee.id;
  const now = new Date();
  await prisma.$transaction([
    prisma.order.update({
      where: { id },
      data: { driverEmployeeId: employee.id, driverAssignedAt: now, driverAcceptedAt: selfAssign ? now : null },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId: id,
        status: order.status as $Enums.OrderStatus,
        employeeId: ctx.employeeId ?? null,
        userId: ctx.userId ?? null,
        notes: selfAssign ? `${employee.fullName} tomó la entrega` : `Repartidor asignado: ${employee.fullName}`,
      },
    }),
  ]);
  if (!selfAssign) {
    await persistNotification({
      organizationId,
      locationId: order.locationId,
      kind: "info",
      title: `Entrega asignada · Pedido #${Number(order.orderNumber)}`,
      body: "Acéptala desde Entregas para salir en camino.",
      severity: "info",
      recipientUserId: employee.userId,
      link: "/repartidor",
      metadata: { orderId: id },
    }).catch((err) => console.error("[orders] notificación de reparto:", err));
  }
  void announceOrderChange(organizationId, id);
  return getOrderDetail(organizationId, id);
}

/** El repartidor acepta la entrega que le asignaron (o toma una libre). */
export async function acceptDelivery(organizationId: string, id: string, ctx: StatusCtx): Promise<OrderDetail | null> {
  if (!ctx.employeeId) throw new Error("Tu usuario no tiene un empleado vinculado para repartir");
  const order = await prisma.order.findFirst({ where: { id, organizationId }, select: { driverEmployeeId: true, driverAcceptedAt: true } });
  if (!order) throw new Error("Pedido no encontrado");
  if (order.driverEmployeeId && order.driverEmployeeId !== ctx.employeeId && order.driverAcceptedAt) {
    throw new Error("Otro repartidor ya aceptó esta entrega");
  }
  return assignDriver(organizationId, id, ctx.employeeId, { ...ctx, accept: true });
}
