import type { Prisma } from "@prisma/client"
import { PosError } from "@/lib/pos/errors"
import { round2 } from "@/lib/pos/money"

/**
 * Carga a la cuenta del cliente la parte de una venta que se paga a crédito.
 * Siempre dentro de la transacción de la venta: no existe venta a crédito sin su saldo.
 */
export async function chargeSaleToCredit(
  tx: Prisma.TransactionClient,
  organizationId: string,
  input: { customerId?: string | null; amount: number; saleId: string; description: string }
) {
  if (!input.customerId) throw new PosError("Selecciona un cliente para vender a crédito", 400)
  const policy = await tx.creditPolicy.findUnique({ where: { organizationId } })
  if (!policy?.creditEnabled) throw new PosError("Las ventas a crédito no están habilitadas", 409)
  const account = await tx.customerCredit.upsert({
    where: { customerId: input.customerId },
    create: { organizationId, customerId: input.customerId, creditLimit: policy.defaultLimit, useDefaultLimit: true },
    update: {},
  })
  if (["suspended", "closed"].includes(account.status)) throw new PosError("La cuenta de crédito del cliente está bloqueada", 409)
  const limit = account.useDefaultLimit ? policy.defaultLimit : account.creditLimit
  const balanceAfter = round2(Number(account.currentBalance) + input.amount)
  if (limit != null && balanceAfter > Number(limit)) throw new PosError(`Límite de crédito excedido. Disponible: $${Math.max(0, Number(limit) - Number(account.currentBalance)).toFixed(2)}`, 409)
  const reserved = await tx.customerCredit.updateMany({
    where: { id: account.id, status: { notIn: ["suspended", "closed"] }, ...(limit != null ? { currentBalance: { lte: Number(limit) - input.amount } } : {}) },
    data: { currentBalance: { increment: input.amount }, status: "active" },
  })
  if (!reserved.count) throw new PosError("El crédito disponible cambió. Revisa el saldo e intenta de nuevo", 409)
  const updatedCredit = await tx.customerCredit.findUniqueOrThrow({ where: { id: account.id }, select: { currentBalance: true } })
  await tx.creditTransaction.create({
    data: {
      creditId: account.id,
      customerId: input.customerId,
      organizationId,
      type: "charge",
      amount: input.amount,
      balanceAfter: updatedCredit.currentBalance,
      description: input.description,
      referenceType: "sale",
      referenceId: input.saleId,
      dueDate: new Date(Date.now() + policy.maxDaysToPay * 86400000),
    },
  })
}
