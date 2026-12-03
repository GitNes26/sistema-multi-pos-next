import type { $Enums, Prisma } from "@prisma/client";
import { releaseSaleContainers } from "@/lib/deposits/server";
import { prisma } from "@/lib/db";
import { CrudError } from "@/lib/crud/types";
import { persistNotification } from "@/lib/notifications/helpers";

// FASE — Sistema de devoluciones/cambios.

const num = (v: unknown) => (v == null ? 0 : Number(v));
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Opciones de bonificación vigentes y datos del cliente al que se le abonaría. */
export interface ReturnSettlementContext {
  loyaltyEnabled: boolean;
  pointsPerCurrency: number;
  creditEnabled: boolean;
  customer: { id: string; name: string; points: number; creditBalance: number; hasCreditAccount: boolean } | null;
}

async function settlementContext(
  db: Pick<typeof prisma, "organization" | "customer" | "customerCredit">,
  organizationId: string,
  customerId: string | null
): Promise<ReturnSettlementContext> {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { loyaltyEnabled: true, pointsPerCurrency: true, creditPolicy: { select: { creditEnabled: true } } },
  });
  const customer = customerId
    ? await db.customer.findFirst({ where: { id: customerId, organizationId }, select: { id: true, fullName: true, points: true } })
    : null;
  const credit = customer ? await db.customerCredit.findFirst({ where: { customerId: customer.id, organizationId }, select: { currentBalance: true } }) : null;
  return {
    loyaltyEnabled: Boolean(org?.loyaltyEnabled),
    pointsPerCurrency: num(org?.pointsPerCurrency),
    creditEnabled: Boolean(org?.creditPolicy?.creditEnabled),
    customer: customer
      ? { id: customer.id, name: customer.fullName, points: num(customer.points), creditBalance: num(credit?.currentBalance), hasCreditAccount: Boolean(credit) }
      : null,
  };
}

/** Contexto para el diálogo de nueva devolución: cliente de la venta y opciones habilitadas. */
export async function getSaleReturnContext(organizationId: string, saleId: string, customerId?: string | null) {
  const sale = await prisma.sale.findFirst({ where: { id: saleId, organizationId }, select: { customerId: true } });
  if (!sale) throw new CrudError("Venta no encontrada", 404);
  return { ...(await settlementContext(prisma, organizationId, sale.customerId ?? customerId ?? null)), saleHasCustomer: Boolean(sale.customerId) };
}

/** Cuánto se le debe entregar al cliente: todo en reembolso; en un cambio, solo lo que sobra. */
function amountDue(ret: { returnType: string; total: unknown; exchangeItems: unknown }) {
  if (ret.returnType === "refund") return round2(num(ret.total));
  if (ret.returnType === "exchange") {
    const lines = (Array.isArray(ret.exchangeItems) ? ret.exchangeItems : []) as { quantity: number; unitPrice: number }[];
    const exchangeTotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
    return Math.max(0, round2(num(ret.total) - exchangeTotal));
  }
  return 0;
}

/** Cuánto debe pagar el cliente cuando el producto de cambio cuesta más que lo devuelto. */
function exchangeExtra(ret: { returnType: string; total: unknown; exchangeItems: unknown }) {
  if (ret.returnType !== "exchange") return 0;
  const lines = (Array.isArray(ret.exchangeItems) ? ret.exchangeItems : []) as { quantity: number; unitPrice: number }[];
  const exchangeTotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  return Math.max(0, round2(exchangeTotal - num(ret.total)));
}

export interface RefundPaymentInput {
  method: $Enums.PaymentMethod;
  amount: number;
  reference?: string;
}

function generateCouponCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "DEV-";
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// ── Crear devolución ────────────────────────────────────────────────────────

export interface CreateReturnInput {
  saleId: string;
  returnType: "exchange" | "refund" | "coupon" | "points" | "credit";
  /** Cliente a quien se bonifica cuando la venta no tiene uno ligado. */
  customerId?: string | null;
  reason?: string;
  notes?: string;
  items: {
    saleItemId: string;
    quantity: number;
    reason?: string;
    restockable?: boolean;
  }[];
  // Para exchange: producto(s) que se entregan a cambio (el precio se toma del servidor)
  exchangeItems?: { productId: string; variantId?: string | null; quantity: number }[];
}

interface ExchangeLine {
  productId: string;
  variantId: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
}

/** Existencia disponible en una sucursal para un producto estándar/variante. */
async function stockAt(
  db: Pick<typeof prisma, "inventory">,
  organizationId: string,
  locationId: string,
  line: { productId: string; variantId: string | null }
) {
  const inv = await db.inventory.findFirst({
    where: {
      organizationId,
      locationId,
      locationType: "location",
      ...(line.variantId ? { variantId: line.variantId } : { productId: line.productId, variantId: null }),
    },
    select: { id: true, quantity: true, unitId: true },
  });
  return inv ? { id: inv.id, quantity: num(inv.quantity), unitId: inv.unitId } : null;
}

/** Valida y precia el producto de reemplazo; avisa si no hay existencia. */
async function resolveExchange(
  db: typeof prisma,
  organizationId: string,
  locationId: string,
  raw: CreateReturnInput["exchangeItems"]
): Promise<ExchangeLine[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new CrudError("Elige el producto que se entregará a cambio", 400, "exchangeItems");
  }
  const lines: ExchangeLine[] = [];
  for (const item of raw) {
    const quantity = Number(item?.quantity);
    if (!item?.productId || !Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity)) {
      throw new CrudError("La cantidad del producto de cambio debe ser un entero mayor que cero", 400, "exchangeItems");
    }
    const product = await db.product.findFirst({
      where: { id: item.productId, organizationId, isActive: true, productType: "standard" },
      select: { id: true, name: true, trackInventory: true, variants: { where: { isActive: true }, select: { id: true, name: true, price: true } } },
    });
    if (!product) throw new CrudError("El producto de cambio no está disponible", 404, "exchangeItems");
    const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : product.variants[0];
    if (!variant) throw new CrudError(`"${product.name}" no tiene una variante activa`, 400, "exchangeItems");
    const name = product.variants.length > 1 ? `${product.name} · ${variant.name}` : product.name;
    if (product.trackInventory) {
      const inv = await stockAt(db, organizationId, locationId, { productId: product.id, variantId: variant.id });
      const have = inv?.quantity ?? 0;
      if (have < quantity) {
        throw new CrudError(
          `Sin existencia suficiente de "${name}" en la sucursal (hay ${have}, se necesitan ${quantity}). Elige otro producto o repón el inventario antes de continuar`,
          409,
          "exchangeItems"
        );
      }
    }
    lines.push({ productId: product.id, variantId: variant.id, name, quantity, unitPrice: num(variant.price) });
  }
  return lines;
}

/** Productos estándar con su existencia en la sucursal de la venta, para elegir el cambio. */
export async function searchExchangeOptions(organizationId: string, saleId: string, q: string) {
  const sale = await prisma.sale.findFirst({ where: { id: saleId, organizationId }, select: { locationId: true } });
  if (!sale) throw new CrudError("Venta no encontrada", 404);
  const term = q.trim();
  const products = await prisma.product.findMany({
    where: {
      organizationId,
      isActive: true,
      productType: "standard",
      ...(term ? { OR: [{ name: { contains: term } }, { variants: { some: { OR: [{ sku: { contains: term } }, { barcode: { contains: term } }] } } }] } : {}),
    },
    select: { id: true, name: true, trackInventory: true, variants: { where: { isActive: true }, select: { id: true, name: true, price: true } } },
    orderBy: { name: "asc" },
    take: 12,
  });
  const out: { productId: string; variantId: string; name: string; price: number; stock: number | null }[] = [];
  for (const p of products) {
    for (const v of p.variants) {
      const inv = p.trackInventory ? await stockAt(prisma, organizationId, sale.locationId, { productId: p.id, variantId: v.id }) : null;
      out.push({
        productId: p.id,
        variantId: v.id,
        name: p.variants.length > 1 ? `${p.name} · ${v.name}` : p.name,
        price: num(v.price),
        stock: p.trackInventory ? inv?.quantity ?? 0 : null,
      });
    }
  }
  return out;
}

export async function createReturn(
  organizationId: string,
  userId: string,
  input: CreateReturnInput
) {
  if (!["exchange", "refund", "coupon", "points", "credit"].includes(input.returnType)) {
    throw new CrudError("Tipo de devolución inválido", 400, "returnType");
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new CrudError("Selecciona al menos un producto para devolver", 400, "items");
  }
  const seenItems = new Set<string>();
  for (const item of input.items) {
    if (!item?.saleItemId || !Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new CrudError("La cantidad a devolver debe ser mayor que cero", 400, "items");
    }
    if (Math.round(item.quantity * 1000) !== item.quantity * 1000) {
      throw new CrudError("La cantidad admite como máximo tres decimales", 400, "items");
    }
    if (seenItems.has(item.saleItemId)) {
      throw new CrudError("No repitas el mismo producto en la devolución", 400, "items");
    }
    seenItems.add(item.saleItemId);
  }
  const result = await prisma.$transaction(async (tx) => {
  // Bloquea la venta para que dos solicitudes simultáneas no calculen ambas
  // sobre la misma cantidad todavía disponible.
  const locked = await tx.sale.updateMany({
    where: { id: input.saleId, organizationId, status: "completed" },
    data: { status: "completed" },
  });
  if (locked.count !== 1) {
    const exists = await tx.sale.findFirst({ where: { id: input.saleId, organizationId }, select: { id: true } });
    if (!exists) throw new CrudError("Venta no encontrada", 404);
    throw new CrudError("Solo se pueden devolver ventas completadas", 400);
  }

  const sale = await tx.sale.findFirst({
    where: { id: input.saleId, organizationId },
    include: {
      items: true,
      payments: true,
      customer: true,
      cashSession: true,
    },
  });
  if (!sale) throw new CrudError("Venta no encontrada", 404);
  if (sale.status === "voided") throw new CrudError("No se puede devolver una venta anulada", 400);

  // Una venta admite una sola devolución vigente (las rechazadas no cuentan).
  const vigente = await tx.saleReturn.findFirst({
    where: { saleId: input.saleId, organizationId, status: { not: "rejected" } },
    select: { returnNumber: true },
  });
  if (vigente) {
    throw new CrudError(`Esta venta ya tiene la devolución DEV-${Number(vigente.returnNumber)}. No se admite otra`, 409);
  }

  // Puntos y crédito necesitan un cliente: el de la venta o el que se asigne aquí.
  let assignedCustomerId: string | null = null;
  if (input.returnType === "points" || input.returnType === "credit") {
    const ctx = await settlementContext(tx, organizationId, sale.customerId ?? input.customerId ?? null);
    if (input.returnType === "points" && !ctx.loyaltyEnabled) throw new CrudError("La lealtad no está habilitada", 400, "returnType");
    if (input.returnType === "credit" && !ctx.creditEnabled) throw new CrudError("El crédito no está habilitado", 400, "returnType");
    if (!ctx.customer) throw new CrudError("Asigna o registra un cliente para bonificar la devolución", 400, "customerId");
    assignedCustomerId = sale.customerId ? null : ctx.customer.id;
  }

  const exchangeLines = input.returnType === "exchange"
    ? await resolveExchange(tx as unknown as typeof prisma, organizationId, sale.locationId, input.exchangeItems)
    : null;

  // Validar que no tenga devoluciones pendientes/completadas que cubran los mismos items
  const existingReturns = await tx.saleReturn.findMany({
    where: { saleId: input.saleId, organizationId, status: { in: ["pending", "approved", "completed"] } },
    include: { items: true },
  });

  // Calcular totales
  let subtotal = 0;
  let tax = 0;
  const returnItems: {
    saleItemId: string;
    productId: string | null;
    variantId: string | null;
    productName: string;
    variantName: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    reason?: string;
    restockable: boolean;
  }[] = [];

  for (const item of input.items) {
    const saleItem = sale.items.find((si) => si.id === item.saleItemId);
    if (!saleItem) throw new CrudError(`Item de venta no encontrado: ${item.saleItemId}`, 404);

    // Verificar que la cantidad no exceda la original
    const alreadyReturned = existingReturns.reduce((acc, ret) => {
      const ri = ret.items.find((i) => i.saleItemId === item.saleItemId);
      return acc + (ri ? num(ri.quantity) : 0);
    }, 0);
    const maxReturnable = num(saleItem.quantity) - alreadyReturned;
    if (item.quantity > maxReturnable) {
      throw new CrudError(
        `Cantidad excesiva para "${saleItem.productName}". Máximo retornable: ${maxReturnable}`,
        400
      );
    }

    // Se devuelve lo que el cliente realmente pagó: precio de lista menos la parte del
    // descuento (promoción, cupón o manual) que le tocó a la partida al venderse.
    const soldQty = num(saleItem.quantity);
    const paidLine = saleItem.lineTotal != null
      ? num(saleItem.lineTotal)
      : Math.max(0, (saleItem.totalPrice != null ? num(saleItem.totalPrice) : soldQty * num(saleItem.unitPrice)) - num(saleItem.discount));
    const lineTotal = soldQty > 0 ? Math.round(((paidLine * item.quantity) / soldQty) * 100) / 100 : 0;
    const unitPrice = item.quantity > 0 ? Math.round((lineTotal / item.quantity) * 100) / 100 : 0;
    const itemTax = num(saleItem.taxRate) * lineTotal;

    subtotal += lineTotal;
    tax += itemTax;

    returnItems.push({
      saleItemId: saleItem.id,
      productId: saleItem.productId,
      variantId: saleItem.variantId,
      productName: saleItem.productName,
      variantName: saleItem.variantName,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      reason: item.reason,
      restockable: item.restockable ?? true,
    });
  }

  const total = Math.round((subtotal + tax) * 100) / 100;

  // Crear la devolución
  const ret = await tx.saleReturn.create({
    data: {
      organizationId,
      saleId: input.saleId,
      locationId: sale.locationId,
      cashSessionId: null,
      employeeId: sale.employeeId,
      userId,
      returnType: input.returnType,
      customerId: assignedCustomerId,
      status: "pending",
      reason: input.reason,
      subtotal,
      tax,
      total,
      notes: input.notes,
      exchangeItems: (exchangeLines ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
      items: {
        create: returnItems,
      },
    },
    include: { items: true },
  });

  return {
    ret,
    saleNum: String(sale.locationSaleNumber ?? sale.saleNumber),
    customerName: sale.customer?.fullName ?? null,
  };
  });

  const { ret, saleNum, customerName } = result;
  // Notificar a la organización sobre la nueva devolución
  const typeName = { refund: "Reembolso", coupon: "Cupón", points: "Puntos", credit: "Crédito", exchange: "Cambio" }[input.returnType];
  persistNotification({
    organizationId,
    locationId: ret.locationId,
    kind: "info",
    title: `Nueva devolución — Venta #${saleNum}`,
    body: `${typeName} por ${num(ret.total).toLocaleString("es-MX", { style: "currency", currency: "MXN" })}${customerName ? ` · ${customerName}` : ""}`,
    severity: "warning",
    metadata: { returnType: input.returnType, saleNumber: saleNum, total: num(ret.total) },
  }).catch((err) => console.error("[returns] notification failed:", err));

  return ret;
}

// ── Aprobar devolución ──────────────────────────────────────────────────────

export async function approveReturn(
  organizationId: string,
  returnId: string
) {
  const updated = await prisma.saleReturn.updateMany({
    where: { id: returnId, organizationId, status: "pending" },
    data: { status: "approved" },
  });
  if (updated.count !== 1) {
    const exists = await prisma.saleReturn.findFirst({ where: { id: returnId, organizationId }, select: { id: true } });
    if (!exists) throw new CrudError("Devolución no encontrada", 404);
    throw new CrudError("Solo se pueden aprobar devoluciones pendientes", 409);
  }
  return prisma.saleReturn.findFirstOrThrow({ where: { id: returnId, organizationId } });
}

// ── Procesar/devolver ───────────────────────────────────────────────────────

/** Bonifica al cliente: puntos (con la política de conversión) y/o abono a su deuda de crédito. */
async function applyBonus(
  tx: Prisma.TransactionClient,
  organizationId: string,
  ret: { id: string; saleId: string; returnNumber: bigint },
  customerId: string,
  pointsAmount: number,
  creditAmount: number
) {
  if (pointsAmount > 0) {
    const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { pointsPerCurrency: true } });
    const points = Math.round(pointsAmount * num(org?.pointsPerCurrency));
    if (points > 0) {
      await tx.customer.update({ where: { id: customerId }, data: { points: { increment: points } } });
      await tx.loyaltyTransaction.create({
        data: {
          organizationId,
          customerId,
          saleId: ret.saleId,
          kind: "earn",
          points,
          note: `Bonificación por devolución DEV-${Number(ret.returnNumber)}`,
        },
      });
      await tx.saleReturn.update({ where: { id: ret.id }, data: { pointsAwarded: points } });
    }
  }
  if (creditAmount > 0) {
    const account = await tx.customerCredit.findFirst({ where: { customerId, organizationId } });
    if (!account) throw new CrudError("El cliente no tiene cuenta de crédito", 400, "creditAmount");
    const updated = await tx.customerCredit.updateMany({
      where: { id: account.id, currentBalance: { gte: creditAmount } },
      data: { currentBalance: { decrement: creditAmount } },
    });
    if (updated.count !== 1) throw new CrudError("El abono a crédito excede el adeudo del cliente", 400, "creditAmount");
    const balanceAfter = num((await tx.customerCredit.findUniqueOrThrow({ where: { id: account.id }, select: { currentBalance: true } })).currentBalance);
    if (balanceAfter <= 0) await tx.customerCredit.update({ where: { id: account.id }, data: { status: "settled" } });
    await tx.creditTransaction.create({
      data: {
        creditId: account.id,
        customerId,
        organizationId,
        type: "payment",
        amount: creditAmount,
        balanceAfter,
        description: `Bonificación por devolución DEV-${Number(ret.returnNumber)}`,
        referenceType: "return",
        referenceId: ret.id,
        paidAt: new Date(),
      },
    });
    await tx.saleReturn.update({ where: { id: ret.id }, data: { creditApplied: creditAmount } });
  }
}

export async function completeReturn(
  organizationId: string,
  returnId: string,
  userId: string,
  input: {
    refundPayments?: RefundPaymentInput[];
    cashSessionId?: string;
    /** Parte del monto (en dinero) que se bonifica como puntos de lealtad. */
    pointsAmount?: number;
    /** Parte del monto que se abona a la deuda de crédito del cliente. */
    creditAmount?: number;
    /** Cliente a quien se bonifica si la venta no lo tenía. */
    customerId?: string | null;
    /** Cambio más caro: cómo pagó el cliente la diferencia (el efectivo entra a la caja). */
    collectPayments?: RefundPaymentInput[];
  } = {}
) {
  const employee = await prisma.employee.findFirst({ where: { userId }, select: { id: true } });
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.saleReturn.updateMany({
      where: { id: returnId, organizationId, status: "approved" },
      data: { status: "completed" },
    });
    if (claimed.count !== 1) {
      const exists = await tx.saleReturn.findFirst({ where: { id: returnId, organizationId }, select: { id: true } });
      if (!exists) throw new CrudError("Devolución no encontrada", 404);
      throw new CrudError("Solo se pueden procesar devoluciones aprobadas", 409);
    }

    const ret = await tx.saleReturn.findFirst({
      where: { id: returnId, organizationId },
      include: {
        items: true,
        sale: { include: { customer: true, payments: true } },
      },
    });
    if (!ret) throw new CrudError("Devolución no encontrada", 404);

    const due = amountDue(ret);
    const extra = exchangeExtra(ret);
    if (extra > 0.009) {
      const collected = input.collectPayments ?? [];
      const allowedIn = new Set<$Enums.PaymentMethod>(["cash", "card", "wallet", "transfer", "other"]);
      let sum = 0;
      for (const payment of collected) {
        const amount = round2(Number(payment?.amount));
        if (!allowedIn.has(payment?.method) || !Number.isFinite(amount) || amount <= 0) {
          throw new CrudError("Medio o importe de cobro inválido", 400, "collectPayments");
        }
        if (payment.method !== "cash" && !payment.reference?.trim()) {
          throw new CrudError("Agrega la referencia o comprobante del cobro", 400, "collectPayments");
        }
        sum = round2(sum + amount);
      }
      if (Math.abs(sum - extra) > 0.009) {
        throw new CrudError(`Cobra exactamente la diferencia del cambio (${extra.toFixed(2)})`, 400, "collectPayments");
      }
      if (collected.some((p) => p.method === "cash")) {
        if (!input.cashSessionId) throw new CrudError("Selecciona la caja abierta que recibirá el efectivo", 400, "cashSessionId");
        const cashSession = await tx.cashSession.findFirst({
          where: { id: input.cashSessionId, organizationId, locationId: ret.locationId, status: "open" },
          select: { id: true },
        });
        if (!cashSession) throw new CrudError("La caja seleccionada no está abierta en la sucursal de la venta", 409, "cashSessionId");
        await tx.saleReturn.update({ where: { id: returnId }, data: { cashSessionId: cashSession.id } });
      }
      // Importes negativos = dinero que entra (compensan los reembolsos en el corte de caja).
      await tx.saleReturnPayment.createMany({
        data: collected.map((p) => ({ returnId, method: p.method, amount: -round2(Number(p.amount)), reference: p.reference?.trim() || null })),
      });
    } else if (input.collectPayments?.length) {
      throw new CrudError("Este cambio no tiene diferencia a cobrar", 400, "collectPayments");
    }
    const bonusCustomerId = ret.customerId ?? ret.sale.customerId ?? input.customerId ?? null;
    const splits = (ret.returnType === "refund" || ret.returnType === "exchange") && due > 0;
    const pointsAmount = splits ? round2(Math.max(0, Number(input.pointsAmount) || 0)) : 0;
    const creditAmount = splits ? round2(Math.max(0, Number(input.creditAmount) || 0)) : 0;
    if (pointsAmount > 0 || creditAmount > 0) {
      const ctx = await settlementContext(tx, organizationId, bonusCustomerId);
      if (!ctx.customer) throw new CrudError("Asigna o registra un cliente para bonificar", 400, "customerId");
      if (pointsAmount > 0 && !ctx.loyaltyEnabled) throw new CrudError("La lealtad no está habilitada", 400, "pointsAmount");
      if (creditAmount > 0) {
        if (!ctx.creditEnabled) throw new CrudError("El crédito no está habilitado", 400, "creditAmount");
        if (creditAmount - ctx.customer.creditBalance > 0.009) {
          throw new CrudError(`El abono a crédito no puede exceder el adeudo del cliente (${ctx.customer.creditBalance.toFixed(2)})`, 400, "creditAmount");
        }
      }
      if (!ret.customerId && !ret.sale.customerId) await tx.saleReturn.update({ where: { id: returnId }, data: { customerId: ctx.customer.id } });
    }

    if (ret.returnType === "refund" || (ret.returnType === "exchange" && due > 0)) {
      const requested = input.refundPayments ?? [];
      const toDeliver = round2(due - pointsAmount - creditAmount);
      if (toDeliver < -0.009) throw new CrudError("Las bonificaciones exceden lo que se debe al cliente", 400, "refundPayments");
      if (toDeliver > 0.009 && (!Array.isArray(requested) || requested.length === 0)) {
        throw new CrudError("Registra cómo se entregó el reembolso", 400, "refundPayments");
      }
      const allowed = new Set<$Enums.PaymentMethod>(["cash", "card", "wallet", "transfer", "other"]);
      const allocations = new Map<$Enums.PaymentMethod, { amount: number; reference: string | null }>();
      for (const payment of requested) {
        const amount = round2(Number(payment?.amount));
        const reference = payment?.reference?.trim() || null;
        if (!allowed.has(payment?.method) || !Number.isFinite(amount) || amount <= 0) {
          throw new CrudError("Medio o importe de reembolso inválido", 400, "refundPayments");
        }
        if (payment.method !== "cash" && !reference) {
          throw new CrudError("Agrega la referencia o comprobante del reembolso", 400, "refundPayments");
        }
        const previous = allocations.get(payment.method);
        allocations.set(payment.method, {
          amount: round2((previous?.amount ?? 0) + amount),
          reference: reference ?? previous?.reference ?? null,
        });
      }
      const allocatedTotal = round2([...allocations.values()].reduce((sum, payment) => sum + payment.amount, 0));
      if (Math.abs(allocatedTotal - toDeliver) > 0.009) {
        throw new CrudError("La suma de los reembolsos y bonificaciones debe coincidir con lo que se debe al cliente", 400, "refundPayments");
      }

      const available = new Map<$Enums.PaymentMethod, number>();
      for (const payment of ret.sale.payments) {
        const netAmount = payment.method === "cash"
          ? Math.max(0, num(payment.amount) - num(ret.sale.changeGiven))
          : num(payment.amount);
        available.set(payment.method, round2((available.get(payment.method) ?? 0) + netAmount));
      }
      const priorRefunds = await tx.saleReturnPayment.findMany({
        where: {
          returnId: { not: returnId },
          return: { organizationId, saleId: ret.saleId, status: "completed" },
        },
        select: { method: true, amount: true },
      });
      for (const payment of priorRefunds.filter((p) => num(p.amount) > 0)) {
        available.set(payment.method, round2((available.get(payment.method) ?? 0) - num(payment.amount)));
      }
      for (const [method, payment] of allocations) {
        if (payment.amount - (available.get(method) ?? 0) > 0.009) {
          throw new CrudError(`El reembolso por ${method} excede lo pagado con ese medio`, 400, "refundPayments");
        }
      }
      if ((allocations.get("cash")?.amount ?? 0) > 0) {
        if (!input.cashSessionId) {
          throw new CrudError("Selecciona la caja abierta que entregará el efectivo", 400, "cashSessionId");
        }
        const cashSession = await tx.cashSession.findFirst({
          where: {
            id: input.cashSessionId,
            organizationId,
            locationId: ret.locationId,
            status: "open",
          },
          select: { id: true },
        });
        if (!cashSession) {
          throw new CrudError("La caja seleccionada no está abierta en la sucursal de la venta", 409, "cashSessionId");
        }
        await tx.saleReturn.update({ where: { id: returnId }, data: { cashSessionId: cashSession.id } });
      }
      if (allocations.size > 0) {
        await tx.saleReturnPayment.createMany({
          data: [...allocations].map(([method, payment]) => ({
            returnId,
            method,
            amount: payment.amount,
            reference: payment.reference,
          })),
        });
      }
      if (pointsAmount > 0 || creditAmount > 0) await applyBonus(tx, organizationId, ret, bonusCustomerId!, pointsAmount, creditAmount);
    } else if (input.refundPayments?.length) {
      throw new CrudError("Esta resolución no utiliza movimientos de reembolso", 400, "refundPayments");
    }

    // El envase vuelve con el producto: se libera el importe pendiente (sin pagar) de esa venta.
    await releaseSaleContainers(
      tx,
      { organizationId, locationId: ret.locationId, saleId: ret.saleId, customerId: ret.sale.customerId, userId },
      ret.items.map((i) => ({ productId: i.productId, quantity: num(i.quantity) }))
    );

    for (const item of ret.items) {
      if (!item.restockable) continue;
      const inv = await tx.inventory.findFirst({
        where: {
          organizationId,
          locationId: ret.locationId,
          locationType: "location",
          ...(item.variantId
            ? { variantId: item.variantId }
            : { productId: item.productId, variantId: null }),
        },
      });
      if (!inv) {
        throw new CrudError(`No existe inventario para "${item.productName}" en la sucursal de la venta`, 409);
      }
      await tx.inventory.update({
        where: { id: inv.id },
        data: { quantity: { increment: item.quantity } },
      });
      await tx.inventoryMovement.create({
        data: {
          organizationId,
          productId: item.productId,
          variantId: item.variantId,
          locationId: ret.locationId,
          locationType: "location",
          type: "return",
          quantity: item.quantity,
          unitId: inv.unitId,
          reason: `Devolución #${returnId.slice(-8)}: ${item.reason ?? ret.reason ?? "Sin motivo"}`,
          referenceId: returnId,
          employeeId: employee?.id ?? null,
          userId,
        },
      });
    }

    switch (ret.returnType) {
    case "refund": {
      // Reversar puntos ganados en esta venta (proporcional)
      if (ret.sale.customer && num(ret.sale.pointsEarned) > 0) {
        const returnRatio = num(ret.total) / num(ret.sale.total);
        const pointsToReverse = Math.round(num(ret.sale.pointsEarned) * returnRatio);
        if (pointsToReverse > 0) {
          const customer = await tx.customer.findFirst({
            where: { id: ret.sale.customerId!, organizationId },
          });
          if (customer) {
            const reversed = Math.min(num(customer.points), pointsToReverse);
            await tx.customer.update({ where: { id: customer.id }, data: { points: { decrement: reversed } } });
            await tx.loyaltyTransaction.create({
              data: {
                organizationId,
                customerId: customer.id,
                saleId: ret.saleId,
                kind: "adjust",
                points: -reversed,
                note: `Reversa por devolución #${returnId.slice(-8)}`,
              },
            });
          }
        }
      }
      break;
    }
    case "coupon": {
      const code = generateCouponCode();
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + 3); // Vence en 3 meses
      await tx.coupon.create({
        data: { organizationId, customerId: ret.sale.customerId, code, amount: ret.total, expiresAt },
      });
      await tx.saleReturn.update({
        where: { id: returnId },
        data: { couponCode: code, couponAmount: ret.total, couponExpiresAt: expiresAt },
      });
      break;
    }
    case "points": {
      // Bonificar el monto como puntos (cliente de la venta o el asignado a la devolución).
      if (!bonusCustomerId) throw new CrudError("Asigna o registra un cliente para bonificar puntos", 400, "customerId");
      const ctx = await settlementContext(tx, organizationId, bonusCustomerId);
      if (!ctx.loyaltyEnabled) throw new CrudError("La lealtad no está habilitada", 400);
      await applyBonus(tx, organizationId, ret, bonusCustomerId, num(ret.total), 0);
      break;
    }
    case "credit": {
      if (!bonusCustomerId) throw new CrudError("Asigna o registra un cliente para bonificar a crédito", 400, "customerId");
      const ctx = await settlementContext(tx, organizationId, bonusCustomerId);
      if (!ctx.creditEnabled) throw new CrudError("El crédito no está habilitado", 400);
      if (num(ret.total) - (ctx.customer?.creditBalance ?? 0) > 0.009) {
        throw new CrudError("El adeudo del cliente es menor que la devolución: usa devolución de dinero y abona solo el adeudo", 400);
      }
      await applyBonus(tx, organizationId, ret, bonusCustomerId, 0, num(ret.total));
      break;
    }
    case "exchange": {
      // El producto devuelto ya volvió al stock (arriba); aquí sale el de reemplazo.
      const lines = (ret.exchangeItems ?? []) as unknown as ExchangeLine[];
      for (const line of lines) {
        const product = await tx.product.findFirst({ where: { id: line.productId, organizationId }, select: { trackInventory: true } });
        if (!product?.trackInventory) continue;
        const inv = await stockAt(tx, organizationId, ret.locationId, line);
        if (!inv || inv.quantity < line.quantity) {
          throw new CrudError(
            `Sin existencia suficiente de "${line.name}" para entregar el cambio (hay ${inv?.quantity ?? 0}). Repón el inventario y vuelve a procesar`,
            409
          );
        }
        await tx.inventory.update({ where: { id: inv.id }, data: { quantity: { decrement: line.quantity } } });
        await tx.inventoryMovement.create({
          data: {
            organizationId,
            productId: line.variantId ? null : line.productId,
            variantId: line.variantId,
            locationId: ret.locationId,
            locationType: "location",
            type: "sale",
            quantity: -line.quantity,
            unitId: inv.unitId,
            reason: `Cambio DEV-${Number(ret.returnNumber)}: entrega de ${line.name}`,
            referenceId: returnId,
            employeeId: employee?.id ?? null,
            userId,
          },
        });
      }
      break;
    }
    }
  });

  return prisma.saleReturn.findFirst({
    where: { id: returnId, organizationId },
    include: { items: true, refundPayments: true, sale: true },
  });
}

// ── Rechazar devolución ─────────────────────────────────────────────────────

export async function rejectReturn(
  organizationId: string,
  returnId: string
) {
  const updated = await prisma.saleReturn.updateMany({
    where: { id: returnId, organizationId, status: "pending" },
    data: { status: "rejected" },
  });
  if (updated.count !== 1) {
    const exists = await prisma.saleReturn.findFirst({ where: { id: returnId, organizationId }, select: { id: true } });
    if (!exists) throw new CrudError("Devolución no encontrada", 404);
    throw new CrudError("Solo se pueden rechazar devoluciones pendientes", 409);
  }
  return prisma.saleReturn.findFirstOrThrow({ where: { id: returnId, organizationId } });
}

// ── Consultas ───────────────────────────────────────────────────────────────

export async function getSaleReturns(organizationId: string, saleId: string) {
  return prisma.saleReturn.findMany({
    where: { saleId, organizationId },
    include: { items: true, refundPayments: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function getReturnDetail(organizationId: string, returnId: string) {
  const ret = await prisma.saleReturn.findFirst({
    where: { id: returnId, organizationId },
    include: {
      items: true,
      refundPayments: true,
      sale: {
        include: {
          items: true,
          payments: true,
          customer: true,
          returns: {
            where: { status: "completed", returnType: "refund" },
            select: { refundPayments: { select: { method: true, amount: true } } },
          },
        },
      },
      employee: true,
      user: true,
    },
  });
  if (!ret) throw new CrudError("Devolución no encontrada", 404);
  const available = new Map<$Enums.PaymentMethod, number>();
  for (const payment of ret.sale.payments) {
    const amount = payment.method === "cash"
      ? Math.max(0, num(payment.amount) - num(ret.sale.changeGiven))
      : num(payment.amount);
    available.set(payment.method, round2((available.get(payment.method) ?? 0) + amount));
  }
  for (const previousReturn of ret.sale.returns) {
    for (const payment of previousReturn.refundPayments) {
      available.set(payment.method, round2((available.get(payment.method) ?? 0) - num(payment.amount)));
    }
  }
  const settlement = await settlementContext(prisma, organizationId, ret.customerId ?? ret.sale.customerId);
  return {
    ...ret,
    settlement: { ...settlement, due: amountDue(ret), extra: exchangeExtra(ret), customerAssigned: Boolean(ret.customerId ?? ret.sale.customerId) },
    refundAvailability: [...available]
      .filter(([method, amount]) => ["cash", "card", "wallet", "transfer", "other"].includes(method) && amount > 0)
      .map(([method, amount]) => ({ method, amount })),
    openCashSessions: await prisma.cashSession.findMany({
      where: { organizationId, locationId: ret.locationId, status: "open" },
      select: {
        id: true,
        cashRegister: { select: { name: true } },
        openedByUser: { select: { fullName: true } },
      },
      orderBy: { openedAt: "asc" },
    }).then((sessions) => sessions.map((session) => ({
      id: session.id,
      label: `${session.cashRegister.name}${session.openedByUser?.fullName ? ` · ${session.openedByUser.fullName}` : ""}`,
    }))),
  };
}

export async function listReturns(
  organizationId: string,
  filters: { from?: string; to?: string; status?: string; returnType?: string; locationId?: string; page?: number; pageSize?: number }
) {
  const where: Record<string, unknown> = { organizationId };
  if (filters.status) where.status = filters.status;
  if (filters.returnType) where.returnType = filters.returnType;
  if (filters.locationId) where.locationId = filters.locationId;
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from ? { gte: new Date(`${filters.from}T00:00:00`) } : {}),
      ...(filters.to ? { lte: new Date(`${filters.to}T23:59:59.999`) } : {}),
    };
  }

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, filters.pageSize ?? 20);

  const [rows, total] = await Promise.all([
    prisma.saleReturn.findMany({
      where,
      include: {
        items: true,
        refundPayments: true,
        sale: { select: { saleNumber: true, locationSaleNumber: true, total: true, customer: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.saleReturn.count({ where }),
  ]);

  return { rows, total, page, pageSize };
}
