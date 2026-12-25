// Cobro de servicios y rentas (orden de servicio, cita, reservación): validación pura de los pagos que manda el
// modal. El total SIEMPRE lo calcula el servidor; el cliente solo propone cómo se paga.

export const SERVICE_PAYMENT_METHODS = ["cash", "card", "transfer", "credit", "other"] as const
/** Tope de pagos por venta: alcanza para dividir entre 20 personas con pagos combinados. */
export const MAX_PAYMENTS = 40
export type ServicePaymentMethod = (typeof SERVICE_PAYMENT_METHODS)[number]

export interface ServicePaymentEntry {
  method: ServicePaymentMethod
  /** En efectivo es lo recibido (puede exceder: la diferencia es el cambio). */
  amount: number
  reference?: string | null
}

export type ServicePaymentResult =
  | { ok: true; payments: ServicePaymentEntry[]; changeGiven: number }
  | { ok: false; error: string }

const cents = (n: number) => Math.round(n * 100)

/**
 * Lee el cuerpo de la petición: `{ payments: [...] }` o, como antes, `{ method }` (pago exacto).
 * `null` = método inválido o montos que no son números positivos.
 */
export function parseServicePayments(body: unknown): ServicePaymentEntry[] | null {
  const b = (body ?? {}) as { method?: unknown; payments?: unknown }
  const valid = (m: unknown): m is ServicePaymentMethod => SERVICE_PAYMENT_METHODS.includes(m as ServicePaymentMethod)
  if (b.payments === undefined) {
    const method = b.method ?? "cash"
    return valid(method) ? [{ method, amount: 0 }] : null // 0 = «exactamente el total»
  }
  if (!Array.isArray(b.payments) || !b.payments.length || b.payments.length > MAX_PAYMENTS) return null
  const out: ServicePaymentEntry[] = []
  for (const raw of b.payments as { method?: unknown; amount?: unknown; reference?: unknown }[]) {
    const amount = Number(raw?.amount)
    if (!valid(raw?.method) || !Number.isFinite(amount) || cents(amount) <= 0) return null
    const reference = typeof raw.reference === "string" ? raw.reference.trim().slice(0, 120) : ""
    out.push({ method: raw.method, amount: cents(amount) / 100, reference: reference || null })
  }
  return out
}

/** Propina que propone el cliente; `null` si no es un importe válido. */
export function parseTip(body: unknown): number | null {
  const raw = (body as { tip?: unknown } | null)?.tip
  if (raw === undefined || raw === null) return 0
  const tip = Number(raw)
  return Number.isFinite(tip) && tip >= 0 && tip <= 100_000 ? cents(tip) / 100 : null
}

/** Reparte los pagos contra el total del servidor: deben cubrirlo y solo el efectivo puede dar cambio. */
export function settlePayments(entries: ServicePaymentEntry[], total: number): ServicePaymentResult {
  if (entries.length === 1 && entries[0].amount === 0) return { ok: true, payments: [{ ...entries[0], amount: total }], changeGiven: 0 }
  const paid = entries.reduce((s, p) => s + cents(p.amount), 0)
  const change = paid - cents(total)
  if (change < 0) return { ok: false, error: `El pago no cubre el total ($${total.toFixed(2)}). Revisa el monto e intenta de nuevo.` }
  const cash = entries.filter((p) => p.method === "cash").reduce((s, p) => s + cents(p.amount), 0)
  if (change > cash) return { ok: false, error: "Solo el efectivo puede exceder el total: ajusta los montos de tarjeta o transferencia." }
  return { ok: true, payments: entries, changeGiven: change / 100 }
}
