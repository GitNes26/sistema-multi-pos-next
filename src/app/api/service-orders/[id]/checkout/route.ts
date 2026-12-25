import { checkoutContext } from "@/lib/payments/checkout-context"
import { NextRequest, NextResponse } from "next/server"
import { parseServicePayments, parseTip } from "@/lib/payments/service-payment"
import { prisma } from "@/lib/db"
import { checkoutServiceOrder } from "@/lib/service-orders/server"
import { ordersErrorResponse, requireOrdersSession } from "../../helpers"
import { resolveOperator } from "@/lib/station/server"

export const dynamic = "force-dynamic"

// Cobra la orden lista: crea la venta, la liga a la orden y la marca como entregada.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOrdersSession("service_orders.manage")
  if ("response" in guard) return guard.response
  const { id } = await ctx.params
  try {
    const actor = await resolveOperator(guard.session, guard.organizationId, "service_orders.manage")
    if ("response" in actor) return actor.response
    const body = await req.json().catch(() => ({}))
    const payments = parseServicePayments(body)
    const tip = parseTip(body)
    if (tip === null) return NextResponse.json({ ok: false, error: "Propina inválida" }, { status: 400 })
    if (!payments) return NextResponse.json({ ok: false, error: "Método de pago o monto inválido" }, { status: 400 })
    const { userId } = actor.operator
    const employee = await prisma.employee.findFirst({ where: { organizationId: guard.organizationId, userId }, select: { id: true } })
    const result = await checkoutServiceOrder(guard.organizationId, id, payments, { userId, employeeId: employee?.id ?? null }, tip)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    return ordersErrorResponse(err)
  }
}

// Total a cobrar (con los precios vigentes) para mostrarlo en el modal de pago; no cambia nada.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOrdersSession("service_orders.manage")
  if ("response" in guard) return guard.response
  const { id } = await ctx.params
  try {
    const quote = await checkoutServiceOrder(guard.organizationId, id, null, { userId: guard.session.user.id, employeeId: null })
    return NextResponse.json({ ok: true, total: "total" in quote ? quote.total : 0, ...(await checkoutContext(guard.organizationId, quote as { customerId?: string | null; locationId?: string | null })) })
  } catch (err) {
    return ordersErrorResponse(err)
  }
}
