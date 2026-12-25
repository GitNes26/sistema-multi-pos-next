import { prisma } from "@/lib/db"
import { isFeatureEnabled } from "@/lib/features"

/** Lo que el modal de pago necesita saber además del total: cliente, propinas y datos para transferencia. */
export async function checkoutContext(organizationId: string, input: { customerId?: string | null; locationId?: string | null }) {
  const [org, profile, customer, location] = await Promise.all([
    prisma.organization.findUnique({ where: { id: organizationId }, select: { businessMode: true } }),
    prisma.companyProfile.findUnique({ where: { organizationId } }),
    input.customerId
      ? prisma.customer.findFirst({ where: { id: input.customerId, organizationId }, select: { id: true, fullName: true, points: true } })
      : null,
    input.locationId
      ? null
      : prisma.location.findFirst({ where: { organizationId }, orderBy: { createdAt: "asc" }, select: { id: true } }),
  ])
  return {
    locationId: input.locationId ?? location?.id ?? null,
    customer: customer ? { id: customer.id, fullName: customer.fullName, points: Number(customer.points) } : null,
    tipsEnabled: org ? isFeatureEnabled("tips", org.businessMode) : false,
    transferInfo: profile?.transferEnabled
      ? {
          bank: profile.transferBank,
          holder: profile.transferHolder,
          clabe: profile.transferClabe,
          account: profile.transferAccount,
          card: profile.transferCard,
          note: profile.transferNote,
        }
      : null,
  }
}
