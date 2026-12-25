// Banners de la pantalla de turnos: qué promociones, combos y avisos se anuncian ahora. Puro y probado.
// Es una pantalla pública: nunca se muestran cupones ni promociones dirigidas a clientes concretos.

export interface TurnBanner {
  id: string
  kind: "promotion" | "combo" | "notice"
  title: string
  text: string | null
  imageUrl: string | null
  price: number | null
}

export interface PromotionSchedule {
  couponCode: string | null
  requiresCustomer: boolean
  startsAt: Date | null
  endsAt: Date | null
  /** CSV de días (0 = domingo); vacío = todos. */
  weekdays: string | null
  startTime: string | null
  endTime: string | null
  maxUses: number | null
  usesCount: number
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

/** ¿La promoción aplica en este momento, según el reloj de la sucursal? */
export function promotionOnScreen(p: PromotionSchedule, now: Date, timeZone = "America/Mexico_City"): boolean {
  if (p.couponCode || p.requiresCustomer) return false
  if (p.startsAt && p.startsAt > now) return false
  if (p.endsAt && p.endsAt < now) return false
  if (p.maxUses != null && p.usesCount >= p.maxUses) return false
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now)
  const get = (type: string) => parts.find((x) => x.type === type)?.value ?? ""
  const days = (p.weekdays ?? "").split(",").map((d) => d.trim()).filter(Boolean).map(Number)
  if (days.length && !days.includes(DAYS.indexOf(get("weekday")))) return false
  const time = `${get("hour")}:${get("minute")}`
  if (p.startTime && time < p.startTime) return false
  if (p.endTime && time > p.endTime) return false
  return true
}
