import { createHmac, timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/db"
import { DEFAULT_TICKET_WHATSAPP_MESSAGE, fillTicketMessage } from "@/lib/pos/ticket-whatsapp"

// Envío del ticket por WhatsApp (enlace «click to chat»: wa.me abre la app o WhatsApp Web
// con el mensaje escrito; el usuario lo envía desde la cuenta abierta en ese equipo).
// El mensaje lleva un enlace firmado al PDF del ticket: quien tiene el enlace puede verlo,
// pero no se puede adivinar ni alterar (HMAC con el secreto del servidor).

export type TicketShareKind = "sale" | "return"

function secret(): string {
  const value = process.env.TICKET_LINK_SECRET || process.env.NEXTAUTH_SECRET
  if (!value) throw new Error("Falta configurar NEXTAUTH_SECRET")
  return value
}

function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "")
}

const sign = (payload: string) => createHmac("sha256", secret()).update(`ticket:${payload}`).digest("base64url").slice(0, 32)

/** Token público del ticket: «s|r» + id + organización, firmado. */
export function ticketToken(kind: TicketShareKind, id: string, organizationId: string): string {
  const payload = Buffer.from(`${kind === "sale" ? "s" : "r"}.${id}.${organizationId}`).toString("base64url")
  return `${payload}.${sign(payload)}`
}

export function readTicketToken(token: string): { kind: TicketShareKind; id: string; organizationId: string } | null {
  const [payload, signature] = token.split(".")
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  const [k, id, organizationId] = Buffer.from(payload, "base64url").toString("utf8").split(".")
  if (!id || !organizationId || (k !== "s" && k !== "r")) return null
  return { kind: k === "s" ? "sale" : "return", id, organizationId }
}

export const ticketPublicUrl = (kind: TicketShareKind, id: string, organizationId: string) =>
  `${appUrl()}/api/public/ticket/${ticketToken(kind, id, organizationId)}`

const MXN = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })

export type TicketShareData = {
  /** Teléfono del cliente ligado (solo dígitos) o vacío. */
  phone: string
  customerName: string | null
  /** Teléfono/WhatsApp registrado en Datos de la empresa (de donde se envía). */
  companyPhone: string | null
  message: string
}

/** Arma el mensaje y el teléfono sugerido para enviar el ticket de una venta o devolución. */
export async function ticketShareData(organizationId: string, kind: TicketShareKind, id: string): Promise<TicketShareData> {
  const [profile, organization] = await Promise.all([
    prisma.companyProfile.findUnique({ where: { organizationId }, select: { tradeName: true, legalName: true, phone: true, whatsappTicketMessage: true } }),
    prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
  ])
  const business = profile?.tradeName || profile?.legalName || organization?.name || "nuestro negocio"

  let folio: string
  let total: string
  let customer: { fullName: string; phone: string | null } | null
  if (kind === "sale") {
    const sale = await prisma.sale.findFirst({
      where: { id, organizationId },
      select: {
        saleNumber: true,
        locationSaleNumber: true,
        total: true,
        tip: true,
        depositCharged: true,
        customer: { select: { fullName: true, phone: true } },
        orders: { select: { orderNumber: true, customer: { select: { fullName: true, phone: true } } }, take: 1 },
      },
    })
    if (!sale) throw new Error("Venta no encontrada")
    const order = sale.orders[0]
    folio = order ? `PED-${Number(order.orderNumber)}` : `#${Number(sale.locationSaleNumber ?? sale.saleNumber)}`
    total = MXN(Number(sale.total) + Number(sale.tip ?? 0) + Number(sale.depositCharged ?? 0))
    customer = sale.customer ?? order?.customer ?? null
  } else {
    const ret = await prisma.saleReturn.findFirst({
      where: { id, organizationId },
      select: { returnNumber: true, total: true, sale: { select: { customer: { select: { fullName: true, phone: true } } } } },
    })
    if (!ret) throw new Error("Devolución no encontrada")
    folio = `DEV-${Number(ret.returnNumber)}`
    total = MXN(Number(ret.total))
    customer = ret.sale.customer
  }

  const template = profile?.whatsappTicketMessage?.trim() || DEFAULT_TICKET_WHATSAPP_MESSAGE
  const message = fillTicketMessage(template, {
    cliente: customer?.fullName?.split(" ")[0] ?? "",
    negocio: business,
    folio,
    total,
    enlace: ticketPublicUrl(kind, id, organizationId),
  })
  return {
    phone: (customer?.phone ?? "").replace(/\D/g, ""),
    customerName: customer?.fullName ?? null,
    companyPhone: profile?.phone ?? null,
    message,
  }
}
