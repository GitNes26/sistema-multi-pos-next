import { prisma } from "@/lib/db";
import { appointmentSalePlan, AgendaError } from "@/lib/agenda/server";
import { reservationSalePlan, ReservationError } from "@/lib/reservations/server";
import { serviceOrderSalePlan, ServiceOrderError } from "@/lib/service-orders/server";
import type { PermissionKey } from "@/lib/auth/permission-keys";
import type { PosLineItem } from "@/types/pos";
import { PosError } from "./errors";
import type { SaleSource, SaleSourceType } from "./sale-source";
import type { SourcePlan } from "./sale-source-plan";

/** Cobrar en el POS exige el mismo permiso que cobrar desde su módulo. */
export const SALE_SOURCE_PERMISSION: Record<SaleSourceType, PermissionKey> = {
  service_order: "service_orders.manage",
  appointment: "appointments.manage",
  reservation: "reservations.manage",
};

const LOADERS: Record<SaleSourceType, (organizationId: string, id: string) => Promise<SourcePlan>> = {
  service_order: serviceOrderSalePlan,
  appointment: appointmentSalePlan,
  reservation: reservationSalePlan,
};

function asPosError(error: unknown): unknown {
  if (error instanceof ServiceOrderError || error instanceof AgendaError || error instanceof ReservationError) {
    return new PosError(error.message, error.status);
  }
  return error;
}

export async function loadSourcePlan(organizationId: string, source: SaleSource): Promise<SourcePlan> {
  try {
    const plan = await LOADERS[source.type](organizationId, source.id);
    return {
      ...plan,
      claim: (userId) => plan.claim(userId).catch((error) => Promise.reject(asPosError(error))),
    };
  } catch (error) {
    throw asPosError(error);
  }
}

/** Renglones para el ticket del POS, fijos: son lo que se está cobrando. */
export async function sourceTicketLines(organizationId: string, plan: SourcePlan): Promise<PosLineItem[]> {
  const products = await prisma.product.findMany({
    where: { organizationId, id: { in: plan.items.map((i) => i.productId) } },
    select: { id: true, categoryId: true, imageUrl: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  return plan.items.map((item, index) => ({
    key: `src:${index}:${item.variantId ?? item.productId}`,
    productId: item.productId,
    variantId: item.variantId,
    kind: "standard",
    name: item.productName,
    imageUrl: byId.get(item.productId)?.imageUrl ?? null,
    categoryId: byId.get(item.productId)?.categoryId ?? null,
    unitPrice: item.unitPrice,
    unitAbbrev: "pza",
    qty: item.quantity,
    taxRate: item.taxRate,
    unitId: null,
    trackInventory: item.trackInventory,
    stock: item.quantity,
    notes: item.notes,
    locked: true,
  }));
}
