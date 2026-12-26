// Servicio, cita o renta que se cobra dentro del ticket del POS (reglas puras, sirven en cliente y servidor).

export const SALE_SOURCE_TYPES = ["service_order", "appointment", "reservation"] as const;
export type SaleSourceType = (typeof SALE_SOURCE_TYPES)[number];

export interface SaleSource {
  type: SaleSourceType;
  id: string;
}

export function parseSaleSource(value: unknown): SaleSource | null {
  const raw = value as { type?: unknown; id?: unknown } | null | undefined;
  if (!raw || typeof raw.id !== "string" || !raw.id || raw.id.length > 60) return null;
  return SALE_SOURCE_TYPES.includes(raw.type as SaleSourceType) ? { type: raw.type as SaleSourceType, id: raw.id } : null;
}

/** «tipo:id», como viaja en /pos?cobrar=… */
export function parseSaleSourceParam(param: string | null | undefined): SaleSource | null {
  const [type, id] = (param ?? "").split(":");
  return parseSaleSource({ type, id });
}

/** Junta renglones repetidos del mismo artículo (para editarlos por cantidad). */
export function mergeByVariant(items: { variantId: string; quantity: number }[]) {
  const totals = new Map<string, number>();
  for (const item of items) totals.set(item.variantId, (totals.get(item.variantId) ?? 0) + Number(item.quantity));
  return [...totals].map(([variantId, quantity]) => ({ variantId, quantity }));
}

interface Line {
  productId: string;
  variantId: string | null;
  quantity: number;
  unitPrice: number;
}

/**
 * El ticket puede llevar productos extra, pero debe incluir completo lo que se está cobrando
 * (mismo artículo, al mismo precio) y su descuento de paquete. Devuelve el problema o `null`.
 */
export function sourceCoverageError(
  required: { items: Line[]; discount: number; discountLabel: string },
  sold: { items: Line[]; discounts: { label: string; amount: number }[] }
): string | null {
  const key = (l: Line) => `${l.productId}|${l.variantId ?? ""}|${l.unitPrice.toFixed(2)}`;
  const available = new Map<string, number>();
  for (const line of sold.items) available.set(key(line), (available.get(key(line)) ?? 0) + line.quantity);
  for (const line of required.items) {
    const left = (available.get(key(line)) ?? 0) - line.quantity;
    if (left < -0.0001) return "Al ticket le falta parte de lo que se está cobrando o cambió su precio. Límpialo y vuelve a cargarlo.";
    available.set(key(line), left);
  }
  if (required.discount > 0 && !sold.discounts.some((d) => d.label === required.discountLabel && Math.abs(d.amount - required.discount) < 0.01)) {
    return "Falta el descuento de paquete de la renta. Limpia el ticket y vuelve a cargarla.";
  }
  return null;
}
