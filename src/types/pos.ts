import type { $Enums } from "@prisma/client"

export type PosProductKind = "standard" | "bulk"

export interface PosBulkInfo {
  unitId: string
  unitName: string
  unitAbbrev: string
  minQty: number
  step: number
  maxQty: number
  allowSplit: boolean
  split: {
    unitId: string
    unitName: string
    unitAbbrev: string
    price: number
  } | null
}

export interface PosVariant {
  id: string
  name: string
  price: number
  imageUrl: string | null
  stock: number
  isActive: boolean
  isAvailable: boolean
}

export interface PosProductOptionValue {
  id: string
  value: string
  extraPrice: number
  imageUrl: string | null
  /** Descripción opcional (icono «i» al armar el producto). */
  description?: string | null
  isActive: boolean
}

export interface PosProductOption {
  id: string
  name: string
  required: boolean
  minSelect: number
  maxSelect: number
  position: number
  /** Opción derivada de receta que solo aplica a una variante del servicio. */
  appliesToVariantId?: string | null
  variantRules?: {
    variantId: string
    included: number
    maxSelect: number
    overageMode: "value_price" | "fixed" | "blocked"
    overagePrice: number
  }[]
  effectiveRule?: {
    variantId: string
    included: number
    maxSelect: number
    overageMode: "value_price" | "fixed" | "blocked"
    overagePrice: number
  } | null
  values: PosProductOptionValue[]
}

export interface PosComboItem {
  id: string
  productId: string
  productName: string
  variantId: string | null
  variantName: string | null
  quantity: number
  extraPrice: number
  position: number
}

export interface PosCombo {
  id: string
  name: string
  description: string | null
  imageUrl: string | null
  comboPrice: number
  items: PosComboItem[]
}

export interface PosProduct {
  id: string
  productId: string
  variantId: string | null
  kind: PosProductKind
  name: string
  description: string | null
  sku: string | null
  barcode: string | null
  price: number
  taxRate: number
  categoryId: string | null
  categoryName: string | null
  imageUrl: string | null
  trackInventory: boolean
  isAvailable: boolean
  availabilityNote: string | null
  /** Importe de envase por pieza (0 / ausente = no aplica). */
  depositAmount?: number
  stock: number
  bulk: PosBulkInfo | null
  variantCount: number
  variants: PosVariant[]
  /** Nombre de la opción que distingue las variantes ("Tamaño", "Presentación"…). */
  variantLabel?: string | null
  options: PosProductOption[]
  hasOptions: boolean
}

export interface PosCategory {
  id: string
  parentId: string | null
  name: string
  imageUrl: string | null
  productCount: number
}

export interface PosCustomer {
  id: string
  fullName: string
  phone: string | null
  email: string | null
  customerCode: string | null
  points: number
  imageUrl: string | null
  address: string | null
}

export interface PosPromotionTarget {
  kind: $Enums.PromotionTargetKind
  targetId: string
}

export interface PosPromotion {
  id: string
  name: string
  description: string | null
  descriptionFinal: string | null
  benefit: $Enums.PromoBenefit
  scope: $Enums.PromoScope
  value: number
  buyQuantity: number
  getQuantity: number
  minAmount: number
  minQuantity: number
  couponCode: string | null
  requiresCustomer: boolean
  priority: number
  exclusive: boolean
  maxUses: number | null
  maxUsesPerCustomer: number | null
  usesCount: number
  startsAt: string | null
  endsAt: string | null
  weekdays: string | null
  startTime: string | null
  endTime: string | null
  targets: PosPromotionTarget[]
}

export interface PosCashRegister {
  id: string
  name: string
  folioPrefix: string | null
}

export interface PosLocation {
  id: string
  name: string
  code: string | null
  address: string | null
  phone: string | null
}

export interface PosCashSession {
  id: string
  status: $Enums.CashSessionStatus
  openingCash: number
  openedAt: string
  closingCash: number | null
  closedAt: string | null
  registerId: string
  registerName: string
}

export interface PosOrder {
  id: string
  orderNumber: string
  status: $Enums.OrderStatus
  deliveryMethod: $Enums.DeliveryMethod
  customerName: string | null
  itemsCount: number
  total: number
  createdAt: string
}

export interface PosLoyaltyConfig {
  pointValue: number
  pointsPerCurrency: number
  enabled: boolean
}

export interface PosFeatures {
  combos: boolean
  productBuilder: boolean
  itemNotes: boolean
  tables: boolean
  kds: boolean
  bulkProducts: boolean
  credit: boolean
  tips: boolean
  splitBill: boolean
  /** Envases retornables con importe (tienda, restaurante/café e híbrido). */
  containers: boolean
}

export interface PosTransferInfo {
  bank: string | null
  holder: string | null
  clabe: string | null
  account: string | null
  card: string | null
  note: string | null
}

export interface PosCatalog {
  location: PosLocation
  company: {
    name: string | null
    logoUrl: string | null
    address: string | null
    city: string | null
    phone: string | null
    ticketFooter: string | null
    /** Datos para cobrar por transferencia (solo si la empresa los habilitó). */
    transfer: PosTransferInfo | null
  }
  products: PosProduct[]
  categories: PosCategory[]
  customers: PosCustomer[]
  promotions: PosPromotion[]
  promotionUses: { promotionId: string; customerId: string; usesCount: number }[]
  combos: PosCombo[]
  /** Productos más vendidos de la empresa (ids, del más al menos vendido): alimentan «Favoritos». */
  topSellers: string[]
  registers: PosCashRegister[]
  session: PosCashSession | null
  cashier: { userId: string; employeeId: string | null; name: string }
  loyalty: PosLoyaltyConfig
  features: PosFeatures
}

export interface PosLineItem {
  key: string
  productId: string
  variantId: string | null
  kind: PosProductKind
  name: string
  imageUrl?: string | null
  categoryId: string | null
  unitPrice: number
  unitAbbrev: string
  qty: number
  taxRate: number
  unitId: string | null
  trackInventory: boolean
  stock: number
  bulkQuantityDisplay?: string
  notes?: string
  selectedOptions?: {
    optionId?: string
    optionName: string
    valueIds?: string[]
    value: string
    extraPrice: number
  }[]
  extraPrice?: number
  /** «Varias personas»: a quién pertenece el renglón (se imprime en el plato/bolsa). */
  guestName?: string
  /** Cantidad ya enviada a cocina (mesas · food_service/hybrid). */
  sentQty?: number
  /** Viene de una orden, cita o renta que se está cobrando: no se quita ni se cambia. */
  locked?: boolean
}

export interface PosSalePayload {
  items: {
    productId: string
    variantId: string | null
    productType: $Enums.ProductType
    productName: string
    variantName: string | null
    quantity: number
    unitId: string | null
    unitPrice: number
    totalPrice: number
    discount: number
    taxRate: number
    lineTotal: number
    bulkQuantityDisplay?: string
    trackInventory: boolean
    notes?: string
    selectedOptions?: {
      optionId?: string
      optionName: string
      valueIds?: string[]
      value: string
      extraPrice: number
    }[]
    extraPrice?: number
    guestName?: string | null
  }[]
  customerId?: string
  /** Envases que el cliente trae a cambio, por producto con importe. El servidor recalcula el cobro. */
  containers?: { productId: string; brought: number }[]
  /** Solo para el ticket: importe de envases cobrado (el servidor lo recalcula). */
  /** Importe de envases sin pagar (queda pendiente a nombre del cliente). Solo para mostrar. */
  depositPending?: number
  depositTotal?: number
  subtotal: number
  discount: number
  tax: number
  total: number
  changeGiven: number
  pointsEarned: number
  pointsRedeemed: number
  pointsRedeemedValue: number
  payments: {
    method: $Enums.PaymentMethod
    amount: number
    reference?: string
  }[]
  discounts: { label: string; amount: number; promotionId?: string; loyaltyProgramId?: string; warrantyRuleId?: string; warrantySaleId?: string }[]
  cashSessionId?: string
  cashRegisterId?: string
  couponCode?: string
  nextPurchaseCoupon?: { promotionId: string; amount: number }
  notes?: string
  tableId?: string
  /** Texto de la mesa para el ticket («Mesa 5»). */
  tableLabel?: string
  /** Comanda para llevar enviada a cocina: se cierra al cobrar. */
  kitchenOrderId?: string
  tip?: number
}
