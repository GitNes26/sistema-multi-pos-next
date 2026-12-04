import type { PosLineItem, PosProduct } from "@/types/pos"

// Editar un renglón del ticket antes de cobrar: tocarlo reabre lo que lo armó.
// Lo ya enviado a cocina no se edita (primero se regresa la orden con «Recuperar»).

export type LineEditMode = "bulk" | "builder" | "variant"

/** Cómo se edita un renglón, o null si no se puede (sin opciones, ya en cocina o producto fuera del catálogo). */
export function lineEditMode(line: PosLineItem, product: PosProduct | null | undefined): LineEditMode | null {
  if (!product) return null
  // Granel: su cantidad se ajusta con el modal de peso/monto (igual que antes).
  if (line.kind === "bulk") return product.bulk ? "bulk" : null
  if ((line.sentQty ?? 0) > 0) return null
  if (product.hasOptions && product.options.length > 0) return "builder"
  if (product.variantCount > 1) return "variant"
  return null
}

/** Elecciones del renglón con la forma que espera el constructor (solo importan los ids). */
export function lineBuilderInitial(line: PosLineItem) {
  return {
    variantId: line.variantId,
    selectedOptions: (line.selectedOptions ?? [])
      .filter((o) => o.optionId)
      .map((o) => ({ optionId: o.optionId!, optionName: o.optionName, values: (o.valueIds ?? []).map((id) => ({ id, value: "", extraPrice: 0 })) })),
    notes: line.notes ?? "",
    quantity: line.qty,
  }
}
