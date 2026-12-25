import { prisma } from "@/lib/db"
import { PosError } from "@/lib/pos/server"
import { isFeatureEnabled } from "@/lib/features"
import type { PosSalePayload } from "@/types/pos"
import { settlePayments, type ServicePaymentEntry } from "./service-payment"

/**
 * Completa la venta de un servicio con sus pagos y la liga a la caja abierta de la sucursal (de preferencia la de
 * quien cobra) para que el efectivo entre al corte. Sin caja abierta se cobra igual y se avisa al cajero.
 */
export async function attachServicePayment(
  payload: PosSalePayload,
  entries: ServicePaymentEntry[],
  ctx: { organizationId: string; locationId: string; userId: string },
  tip = 0
): Promise<{ inCashCut: boolean; change: number }> {
  if (tip > 0) {
    const org = await prisma.organization.findUnique({ where: { id: ctx.organizationId }, select: { businessMode: true } })
    if (!org || !isFeatureEnabled("tips", org.businessMode)) throw new PosError("Tu tipo de negocio no maneja propinas", 400)
    payload.tip = tip
  }
  // La propina se cobra además del total y entra a la caja junto con la venta.
  const settled = settlePayments(entries, Math.round((payload.total + tip) * 100) / 100)
  if (!settled.ok) throw new PosError(settled.error, 400)
  const where = { organizationId: ctx.organizationId, locationId: ctx.locationId, status: "open" as const }
  const select = { id: true, cashRegisterId: true }
  const session =
    (await prisma.cashSession.findFirst({ where: { ...where, userId: ctx.userId }, orderBy: { openedAt: "desc" }, select })) ??
    (await prisma.cashSession.findFirst({ where, orderBy: { openedAt: "desc" }, select }))
  payload.payments = settled.payments.map((e) => ({ method: e.method, amount: e.amount, reference: e.reference ?? undefined }))
  payload.changeGiven = settled.changeGiven
  payload.cashSessionId = session?.id
  payload.cashRegisterId = session?.cashRegisterId
  return { inCashCut: Boolean(session), change: settled.changeGiven }
}
