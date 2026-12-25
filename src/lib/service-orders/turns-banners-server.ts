import { prisma } from "@/lib/db"
import { cached, orgTag } from "@/lib/cache"
import { promotionOnScreen, type TurnBanner } from "./turns-banners"

const MAX = 12

async function readSources(organizationId: string) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { businessMode: true } })
  const forMode = org?.businessMode ? [{ OR: [{ businessMode: null }, { businessMode: org.businessMode }] }] : []
  const [location, promotions, combos, publications] = await Promise.all([
    prisma.location.findFirst({ where: { organizationId }, orderBy: { createdAt: "asc" }, select: { timezone: true } }),
    prisma.promotion.findMany({ where: { organizationId, isActive: true, AND: forMode }, orderBy: { priority: "asc" }, take: 50 }),
    prisma.productCombo.findMany({
      where: { organizationId, isActive: true, items: { every: { product: { isActive: true } } } },
      orderBy: { createdAt: "desc" },
      take: MAX,
      select: { id: true, name: true, description: true, imageUrl: true, comboPrice: true, items: { orderBy: { position: "asc" }, select: { product: { select: { name: true, imageUrl: true } } } } },
    }),
    prisma.publication.findMany({ where: { organizationId, isActive: true, AND: forMode }, orderBy: { publishedAt: "desc" }, take: 30 }),
  ])
  return { timeZone: location?.timezone || "America/Mexico_City", promotions, combos, publications }
}

/** Lo que se anuncia ahora en la pantalla de turnos. Las consultas se guardan un minuto; el horario se evalúa al momento. */
export async function getTurnsBanners(organizationId: string, now = new Date()): Promise<TurnBanner[]> {
  const src = await cached(`turns-banners:${organizationId}`, { ttlMs: 60_000, tags: [orgTag(organizationId)] }, () => readSources(organizationId))
  const promos: TurnBanner[] = src.promotions
    .filter((p) => promotionOnScreen(p, new Date(now), src.timeZone))
    .map((p) => ({ id: `promo-${p.id}`, kind: "promotion", title: p.name, text: p.descriptionFinal || p.description, imageUrl: p.imageUrl, price: null }))
  const combos: TurnBanner[] = src.combos.map((c) => ({
    id: `combo-${c.id}`,
    kind: "combo",
    title: c.name,
    text: c.description || c.items.map((i) => i.product.name).join(" + "),
    imageUrl: c.imageUrl ?? c.items.find((i) => i.product.imageUrl)?.product.imageUrl ?? null,
    price: Number(c.comboPrice),
  }))
  const notices: TurnBanner[] = src.publications
    .filter((p) => (!p.startsAt || p.startsAt <= now) && (!p.endsAt || p.endsAt >= now))
    .map((p) => ({ id: `pub-${p.id}`, kind: "notice", title: p.title, text: p.content, imageUrl: p.imageUrl, price: null }))
  return [...promos, ...combos, ...notices].slice(0, MAX)
}
