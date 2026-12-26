import type { PosSalePayload } from "@/types/pos";

/** Lo que cada módulo sabe de su cobro: renglones con precio de servidor y cómo marcarse pagado. */
export interface SourcePlan {
  /** «Orden de servicio #12», para el aviso del ticket. */
  label: string;
  customerId: string | null;
  locationId: string | null;
  items: PosSalePayload["items"];
  subtotal: number;
  discount: number;
  discountLabel: string;
  tax: number;
  total: number;
  notes?: string;
  /** Aparta el cobro (falla si ya se cobró): así dos cajas no lo cobran a la vez. */
  claim(userId: string): Promise<void>;
  /** Lo devuelve a como estaba si la venta no se pudo crear. */
  release(): Promise<void>;
  /** Liga la venta ya creada. */
  finish(sale: { id: string; saleNumber: string }, userId: string): Promise<void>;
}
