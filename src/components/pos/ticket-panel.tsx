"use client"

import { useEffect, useRef, useState } from "react"
import { lineEditMode } from "@/lib/pos/line-edit"
import { GuestModeBar, GuestPicker } from "@/components/shared/guest-picker"
import { groupByGuest } from "@/lib/guests"
import { DialogComponent as GuestDialog } from "@/components/ui/dialog"
import {
  CheckCircle2,
  ChefHat,
  Loader2,
  RotateCcw,
  TicketPercent,
  UserRound,
  Users,
  Wallet,
  Sparkles,
  Split,
  Armchair,
  AlertTriangle,
  X,
} from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { swalToast } from "@/lib/swal"
import { usePosStore, selectCustomer, guestNamesOf } from "@/stores/pos-store"
import { usePosTotals } from "@/hooks/use-pos-totals"
import type { PosLineItem } from "@/types/pos"
import { money } from "@/lib/pos/money"
import { pointsToMoney } from "@/lib/pos/pricing"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { AnimatedNumber } from "@/components/base/animated-number"
import { TicketItemRow } from "./ticket-item-row"
import { SPRING_LAYOUT } from "@/lib/animation-tokens"
import { TableSelector } from "./table-selector"
import { KitchenStatus } from "./kitchen-status"
import { switchTicket } from "@/lib/pos/tickets"
import { useSupervisor } from "./supervisor-gate"
import { OpenAccounts } from "./open-accounts"
import { TableCartBanner } from "./table-cart-banner"

interface TicketPanelProps {
  onEditLine: (item: PosLineItem) => void
  onOpenCustomer: () => void
  onOpenDiscount: () => void
  onCheckout: () => void
  onSplitBill?: (parts: number) => void
}

export function TicketPanel({
  onEditLine,
  onOpenCustomer,
  onOpenDiscount,
  onCheckout,
  onSplitBill,
}: TicketPanelProps) {
  const items = usePosStore((s) => s.items)
  const customerId = usePosStore((s) => s.customerId)
  const promotions = usePosStore((s) => s.promotions)
  const clearTicket = usePosStore((s) => s.clearTicket)
  const setQty = usePosStore((s) => s.setQty)
  const removeItem = usePosStore((s) => s.removeItem)
  const features = usePosStore((s) => s.features)
  const selectedTable = usePosStore((s) => s.selectedTable)
  const setTable = usePosStore((s) => s.setTable)
  const markSent = usePosStore((s) => s.markSent)
  const resetSent = usePosStore((s) => s.resetSent)
  const serviceType = usePosStore((s) => s.serviceType)
  const setServiceType = usePosStore((s) => s.setServiceType)
  const kitchenOrderId = usePosStore((s) => s.kitchenOrderId)
  const setKitchenOrderId = usePosStore((s) => s.setKitchenOrderId)
  const prependSentLines = usePosStore((s) => s.prependSentLines)
  // «Pedir para varias personas»
  const guestMode = usePosStore((s) => s.guestMode)
  const guestNamesState = usePosStore((s) => s.guestNames)
  const activeGuest = usePosStore((s) => s.activeGuest)
  const setGuestMode = usePosStore((s) => s.setGuestMode)
  const setActiveGuest = usePosStore((s) => s.setActiveGuest)
  const addGuest = usePosStore((s) => s.addGuest)
  const setItemGuest = usePosStore((s) => s.setItemGuest)
  const guestNames = guestNamesOf({ guestNames: guestNamesState, items })
  const guestOn = guestMode || items.some((i) => i.guestName)
  const [assigning, setAssigning] = useState<PosLineItem | null>(null)
  const takeaway = serviceType === "takeaway"
  const canSend = takeaway || (selectedTable != null && !selectedTable.id.startsWith("manual-"))

  // Tocar un renglón con tamaños o tópicos lo reabre para editarlo (mientras no se cobre ni se envíe a cocina).
  const products = usePosStore((s) => s.products)
  const configurable = (item: PosLineItem) => {
    const mode = lineEditMode(item, products.find((p) => p.productId === item.productId))
    return mode === "builder" || mode === "variant"
  }
  // Enviar a cocina: líneas del ticket aún no enviadas (qty > sentQty).
  const source = usePosStore((s) => s.source)
  // Lo de una orden no va a cocina.
  const unsentLines = items.filter((i) => !i.locked && i.qty > (i.sentQty ?? 0))
  const anySent = items.some((i) => (i.sentQty ?? 0) > 0)
  const [sendingKitchen, setSendingKitchen] = useState(false)
  const [kitchenError, setKitchenError] = useState<string | null>(null)
  const [lastSent, setLastSent] = useState<{ orderNumber: number; at: number } | null>(null)
  useEffect(() => {
    if (!lastSent) return
    const t = setTimeout(() => setLastSent(null), 4000)
    return () => clearTimeout(t)
  }, [lastSent])

  const t = usePosTotals()
  const customer = selectCustomer(customerId)
  const loyalty = usePosStore((s) => s.loyalty)

  // Customer credit balance
  const [customerDebt, setCustomerDebt] = useState<number | null>(null)
  useEffect(() => {
    if (customerId) {
      fetch(`/api/customer-credit?customerId=${customerId}`, { credentials: "include" })
        .then((r) => r.json())
        .then((d) => {
          if (d.ok && d.credit) setCustomerDebt(Number(d.credit.currentBalance))
          else setCustomerDebt(null)
        })
        .catch(() => setCustomerDebt(null))
    } else {
      setCustomerDebt(null)
    }
  }, [customerId])

  const listRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const prevCountRef = useRef(0)
  const [flash, setFlash] = useState<{ key: string; nonce: number }>({
    key: "",
    nonce: 0,
  })
  const [justAdded, setJustAdded] = useState(false)
  const [tableDialogOpen, setTableDialogOpen] = useState(false)
  const [releasingTable, setReleasingTable] = useState(false)

  const sendToKitchen = async () => {
    if (!canSend || sendingKitchen || unsentLines.length === 0) return
    setSendingKitchen(true)
    setKitchenError(null)
    try {
      const locationId = usePosStore.getState().location.id
      const res = await fetch("/api/pos/kitchen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: takeaway ? null : selectedTable?.id,
          serviceType,
          orderId: takeaway ? kitchenOrderId : null,
          locationId,
          customerId,
          items: unsentLines.map((i) => ({
            key: i.key,
            productId: i.productId,
            variantId: i.variantId,
            productName: i.name,
            productType: i.kind === "bulk" ? "bulk" : "standard",
            quantity: i.qty - (i.sentQty ?? 0),
            unitId: i.unitId,
            unitPrice: i.unitPrice,
            bulkQuantityDisplay: i.bulkQuantityDisplay,
            taxRate: i.taxRate,
            notes: i.notes,
            guestName: i.guestName,
            selectedOptions: i.selectedOptions,
            extraPrice: i.extraPrice,
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) throw new Error(data.error || "No se pudo enviar a cocina")
      unsentLines.forEach((i) => markSent(i.key, i.qty))
      if (takeaway && data.orderId) setKitchenOrderId(data.orderId)
      setLastSent({ orderNumber: data.orderNumber, at: Date.now() })
    } catch (err) {
      setKitchenError(
        err instanceof Error ? err.message : "No se pudo enviar a cocina"
      )
    } finally {
      setSendingKitchen(false)
    }
  }

  // Auto-scroll al fondo solo cuando se AGREGA un producto nuevo
  useEffect(() => {
    const el = listRef.current
    if (el && items.length > prevCountRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
      setJustAdded(true)
      setTimeout(() => setJustAdded(false), 600)
    }
    prevCountRef.current = items.length
  }, [items])

  const notifyChange = (key: string) => {
    setFlash((prev) => ({ key, nonce: prev.nonce + 1 }))
    rowRefs.current[key]?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    })
  }

  const increment = (key: string) => {
    const item = items.find((i) => i.key === key)
    if (!item) return
    if (item.kind === "bulk") {
      onEditLine(item)
      return
    }
    if (item.trackInventory && item.qty + 1 > Math.floor(item.stock)) return
    setQty(key, item.qty + 1)
    notifyChange(key)
  }

  /** Cantidad escrita a mano (p. ej. 50 piezas): respeta la existencia. */
  const setItemQty = async (key: string, qty: number) => {
    const item = items.find((i) => i.key === key)
    if (!item) return
    let next = Math.max(1, Math.floor(qty))
    if (!(await canReduce(item, next))) return
    if (next < (item.sentQty ?? 0)) clampSent(key, next)
    if (item.trackInventory && next > Math.floor(item.stock)) {
      next = Math.max(1, Math.floor(item.stock))
      swalToast(`Solo hay ${next} en existencia`, "warning")
    }
    setQty(key, next)
    notifyChange(key)
  }

  const { approveServedChange} = useSupervisor()

  /** Baja la cantidad enviada junto con la línea cuando un supervisor autorizó el cambio. */
  const clampSent = (key: string, qty: number) =>
    usePosStore.setState((s) => ({ items: s.items.map((i) => (i.key === key && (i.sentQty ?? 0) > qty ? { ...i, sentQty: qty } : i)) }))

  /** ¿Se puede quitar `to` (0 = quitar) de una línea? Lo ya llevado a la mesa pide autorización. */
  const canReduce = async (item: PosLineItem, to: number) => {
    const sent = item.sentQty ?? 0
    if (sent <= 0 || to >= sent) return true
    return approveServedChange(`${to <= 0 ? "Quitar" : "Disminuir"} «${item.name}» (ya llevado a la mesa)`)
  }

  const removeLine = async (key: string) => {
    const item = items.find((i) => i.key === key)
    if (!item) return
    if (!(await canReduce(item, 0))) return
    removeItem(key)
  }

  const decrement = async (key: string) => {
    const item = items.find((i) => i.key === key)
    if (!item) return
    if (item.qty <= 1) {
      await removeLine(key)
      return
    }
    if (!(await canReduce(item, item.qty - 1))) return
    setQty(key, item.qty - 1)
    clampSent(key, item.qty - 1)
    notifyChange(key)
  }

  const clearAll = async () => {
    const served = items.filter((i) => (i.sentQty ?? 0) > 0)
    if (served.length > 0 && !(await approveServedChange("Limpiar el ticket con artículos ya llevados a la mesa"))) return
    clearTicket()
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          <h2 className="font-heading text-base font-semibold tracking-tight">Ticket</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular">
            {items.length} {items.length === 1 ? "artículo" : "artículos"}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={!items.length}
          onClick={() => void clearAll()}
          className="text-muted-foreground hover:text-destructive"
        >
          <RotateCcw className="size-4" />
          Limpiar
        </Button>
      </div>

      {source && (
        <p role="status" className="shrink-0 border-b bg-primary/10 px-4 py-2 text-xs text-primary">
          Cobrando <strong>{source.label}</strong>. Agrega lo que falte y cobra todo junto; «Limpiar» lo quita sin cobrarlo.
        </p>
      )}

      {/* Items list */}
      <div
        ref={listRef}
        className="scrollbar-none flex-1 space-y-2 overflow-y-auto p-3"
      >
        {guestOn ? (
          <GuestModeBar
            compact
            on={guestOn}
            onToggle={setGuestMode}
            names={guestNames}
            active={activeGuest}
            onSelect={setActiveGuest}
            onAdd={addGuest}
          />
        ) : (
          <button
            type="button"
            onClick={() => setGuestMode(true)}
            className="flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed text-xs font-medium text-muted-foreground transition hover:border-primary/50 hover:text-primary"
          >
            <Users className="size-3.5" /> Pedir para varias personas
          </button>
        )}
        <AnimatePresence mode="popLayout">
          {items.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground"
            >
              <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
                <Wallet className="size-6 text-muted-foreground" />
              </div>
              <div className="space-y-1">
                <p className="font-medium text-foreground">Ticket vacío</p>
                <p className="max-w-56 text-sm text-muted-foreground">
                  Toca un producto o escanea su código de barras para empezar.
                </p>
              </div>
            </motion.div>
          ) : (
            groupByGuest(items, (i) => i.guestName).flatMap((group) => [
              ...(group.guest !== null
                ? [
                    <motion.div
                      key={`guest-${group.guest}`}
                      layout
                      className="flex items-center gap-1.5 px-1 pt-1 text-xs font-bold uppercase tracking-wide text-primary"
                    >
                      <UserRound className="size-3.5" /> Para {group.guest}
                    </motion.div>,
                  ]
                : []),
              ...group.items.map((item) => (
              <motion.div
                key={item.key}
                layout
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: -100, scale: 0.9 }}
                transition={SPRING_LAYOUT}
              >
                <TicketItemRow
                  item={item}
                  onAssignGuest={guestOn && !item.locked && (item.sentQty ?? 0) === 0 ? setAssigning : undefined}
                  itemRef={(el) => {
                    rowRefs.current[item.key] = el
                  }}
                  flashNonce={flash.key === item.key ? flash.nonce : 0}
                  onIncrement={increment}
                  onDecrement={(k) => void decrement(k)}
                  onRemove={(k) => void removeLine(k)}
                  onSetQty={(k, q) => void setItemQty(k, q)}
                  onEdit={onEditLine}
                  onConfigure={!item.locked && configurable(item) ? onEditLine : undefined}
                />
              </motion.div>
              )),
            ])
          )}
        </AnimatePresence>
      </div>

      {/* Totals + actions — fixed bottom */}
      <div className="space-y-3 border-t bg-card px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
        {/* Discounts */}
        <AnimatePresence>
          {t.discounts.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-1"
            >
              {t.discounts.map((d, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-2 text-xs text-success-ink"
                >
                  <span className="min-w-0 break-words">{d.label}</span>
                  <span className="shrink-0 whitespace-nowrap font-medium">-{money(d.amount)}</span>
                </div>
              ))}
            </motion.div>
          )}
          {t.pointsRedeemedValue > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center justify-between text-xs text-primary"
            >
              <span>Puntos canjeados ({Math.floor(t.pointsRedeemed)})</span>
              <span className="font-medium">
                -{money(t.pointsRedeemedValue)}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Summary */}
        <div className="space-y-1.5 px-1">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Subtotal</span>
            <span className="tabular-nums">{money(t.subtotal)}</span>
          </div>
          {t.discountTotal > 0 && (
            <div className="flex justify-between text-sm text-success-ink">
              <span>Descuentos</span>
              <span className="tabular-nums">-{money(t.discountTotal)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Impuestos</span>
            <span className="tabular-nums">{money(t.tax)}</span>
          </div>
          <div className="flex items-baseline justify-between border-t border-dashed pt-2.5">
            <span className="text-base font-semibold">Total</span>
            <AnimatedNumber
              value={t.total}
              format={money}
              className="text-3xl font-bold tracking-tight tabular-nums"
            />
          </div>
        </div>

        {/* Mesa: selector, cocina y estado (la fila de acciones tiene su botón) */}
        {features.tables && (
          <>
            <TableSelector
              open={tableDialogOpen}
              onClose={() => setTableDialogOpen(false)}
              onSelect={(t) => {
                // Alterna de cuenta: pausa la actual y carga la de la mesa (o la deja nueva).
                if (selectedTable?.id === t.id) return
                void switchTicket({ type: "table", table: t }).then((n) => {
                  if (n > 0) swalToast(`Mesa ${t.number}: cuenta cargada (${n} ${n === 1 ? "artículo" : "artículos"})`, "info")
                })
              }}
            />

            {/* Comer aquí / Para llevar */}
            <div role="radiogroup" aria-label="Tipo de servicio" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              {([["dine_in", "Comer aquí"], ["takeaway", "Para llevar"]] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={serviceType === value}
                  onClick={() => setServiceType(value)}
                  className={cn(
                    "h-10 rounded-lg text-sm font-semibold transition",
                    serviceType === value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {!takeaway && selectedTable && !selectedTable.id.startsWith("manual-") && <TableCartBanner tableId={selectedTable.id} />}

            {/* Cuentas abiertas: alternar entre mesas y pedidos para llevar */}
            <OpenAccounts refreshKey={lastSent?.at ?? 0} />

            {/* Cocina: orden abierta de la mesa + estado KDS en vivo + cancelar */}
            <KitchenStatus
              tableId={!takeaway && selectedTable && !selectedTable.id.startsWith("manual-") ? selectedTable.id : null}
              orderId={takeaway ? kitchenOrderId : null}
              refreshKey={lastSent?.at ?? 0}
              onKitchenOrderCancelled={resetSent}
            />

            {/* Enviar a cocina (solo mesas reales del mapa) */}
            {canSend &&
              (anySent || unsentLines.length > 0) && (
                <div className="space-y-1.5">
                  {unsentLines.length > 0 ? (
                    <Button
                      size="lg"
                      data-guide="pos-send-kitchen"
                      disabled={sendingKitchen}
                      onClick={sendToKitchen}
                      className="h-12 w-full bg-warning font-semibold text-warning-foreground hover:bg-warning/90 desk:h-11"
                    >
                      {sendingKitchen ? (
                        <Loader2 className="size-5 animate-spin" />
                      ) : (
                        <ChefHat className="size-5" />
                      )}
                      Enviar a cocina
                      <span className="rounded-full bg-black/10 px-2 py-0.5 text-xs tabular">
                        {unsentLines.length}
                      </span>
                    </Button>
                  ) : (
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-success/30 bg-success/5 px-3 py-2 text-xs font-semibold text-success-ink">
                      <CheckCircle2 className="size-4" />
                      Enviado a cocina
                    </div>
                  )}
                  {kitchenError && (
                    <p className="text-center text-xs font-medium text-destructive">
                      {kitchenError}
                    </p>
                  )}
                  {lastSent && !kitchenError && (
                    <p className="text-center text-xs font-semibold text-success-ink">
                      Enviado · Pedido #{lastSent.orderNumber}
                    </p>
                  )}
                </div>
              )}
          </>
        )}

        {/* Acciones en un solo renglón: Cliente (con sus datos) · Descuento · Mesa · Dividir */}
        <div className="flex items-stretch gap-1.5">
          <button
            type="button"
            onClick={onOpenCustomer}
            className={cn(
              "flex h-12 min-w-0 flex-1 touch-manipulation items-center gap-2 rounded-xl border px-3 text-left text-sm font-medium transition hover:bg-muted active:scale-[0.98] desk:h-10",
              customer && "border-accent/50 bg-accent/10 hover:bg-accent/15"
            )}
            aria-label={customer ? `Cliente: ${customer.fullName}. Cambiar` : "Seleccionar cliente"}
          >
            <UserRound className="size-4 shrink-0" />
            {customer ? (
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate">{customer.fullName}</span>
                <span className="flex items-center gap-1.5 text-xs font-normal tabular-nums text-muted-foreground">
                  <span className="text-warning-ink">
                    {Math.floor(customer.points)} pts · {money(pointsToMoney(customer.points, loyalty.pointValue))}
                  </span>
                  {customerDebt != null && customerDebt > 0 && (
                    <span className="inline-flex items-center gap-0.5 font-semibold text-destructive">
                      <AlertTriangle className="size-3" /> Debe {money(customerDebt)}
                    </span>
                  )}
                </span>
              </span>
            ) : (
              <span>Cliente</span>
            )}
          </button>

          <Button
            variant="outline"
            onClick={onOpenDiscount}
            disabled={!items.length}
            className="h-12 shrink-0 gap-1.5 px-3 desk:h-10"
            aria-label="Aplicar descuento"
          >
            <TicketPercent className="size-4" />
            <span className="hidden min-[400px]:inline">Desc.</span>
          </Button>

          {features.tables && !takeaway && (
            <div className="flex shrink-0 items-stretch">
              <Button
                variant={selectedTable ? "default" : "outline"}
                data-guide="pos-table"
                onClick={() => setTableDialogOpen(true)}
                className={cn("h-12 gap-1.5 px-3 desk:h-10", selectedTable && "rounded-r-none")}
                aria-label={selectedTable ? `Mesa ${selectedTable.number}. Cambiar` : "Seleccionar mesa"}
              >
                <Armchair className="size-4" />
                {selectedTable ? selectedTable.number : <span className="hidden min-[400px]:inline">Mesa</span>}
              </Button>
              {selectedTable && (
                <Button
                  variant="outline"
                  className="h-12 w-10 rounded-l-none border-l-0 px-0 text-destructive desk:h-10"
                  aria-label="Quitar mesa del ticket"
                  title="Quitar la mesa del ticket (la cuenta abierta se conserva)"
                  disabled={releasingTable}
                  onClick={async () => {
                    const tableId = selectedTable.id
                    setTable(null)
                    if (tableId.startsWith("manual-")) return
                    // Solo se libera la mesa si no tiene una cuenta abierta en cocina.
                    setReleasingTable(true)
                    try {
                      const res = await fetch(`/api/pos/kitchen?tableId=${tableId}`, { cache: "no-store" })
                      const data = await res.json().catch(() => ({}))
                      if (data.ok && !data.order) {
                        await fetch("/api/tables", {
                          method: "PUT",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: tableId, status: "free" }),
                        })
                        await fetch("/api/tables/session", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ tableId }),
                        })
                      }
                    } catch (err) {
                      console.error("[ticket-panel] Error liberando mesa:", err)
                    } finally {
                      setReleasingTable(false)
                    }
                  }}
                >
                  <X className="size-4" />
                </Button>
              )}
            </div>
          )}

          {features.splitBill && items.length > 0 && t.payable > 0 && onSplitBill && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-12 shrink-0 gap-1.5 px-3 desk:h-10" aria-label="Dividir la cuenta">
                  <Split className="size-4" />
                  <span className="hidden min-[400px]:inline">Dividir</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-auto p-2">
                <p className="px-1 pb-1.5 text-xs font-medium text-muted-foreground">Dividir entre</p>
                <div className="flex gap-1">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <Button key={n} variant="outline" className="size-11 p-0 text-sm tabular" aria-label={`Dividir entre ${n}`} onClick={() => onSplitBill(n)}>
                      {n}
                    </Button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>

        {/* Checkout button */}
        <Button
          size="lg"
          data-guide="pos-checkout"
          // Con cupón, descuento o puntos el ticket puede quedar en $0 y aun así cerrarse.
          disabled={!items.length || (t.payable <= 0 && t.discountTotal <= 0 && t.pointsRedeemedValue <= 0)}
          onClick={onCheckout}
          className={cn(
            "relative h-16 w-full touch-manipulation rounded-2xl px-5 text-base font-semibold desk:h-14 desk:rounded-xl",
            t.payable > 0 && "shadow-e2"
          )}
        >
          <AnimatePresence mode="wait">
            {justAdded ? (
              <motion.span
                key="added"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex items-center gap-2"
              >
                <Sparkles className="size-5" /> Agregado
              </motion.span>
            ) : (
              <motion.span
                key="cobrar"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex w-full items-center justify-between gap-3"
              >
                <span>Cobrar</span>
                <AnimatedNumber
                  value={t.payable}
                  format={money}
                  className="text-xl font-bold tracking-tight tabular-nums"
                />
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </div>
      <GuestDialog
        open={assigning !== null}
        onOpenChange={(o) => !o && setAssigning(null)}
        icon={<UserRound className="size-5 text-primary" />}
        title="¿Para quién es?"
        description={assigning?.name}
        className="sm:max-w-md"
        footer={<Button onClick={() => setAssigning(null)}>Listo</Button>}
      >
        {assigning && (
          <GuestPicker
            names={guestNames}
            value={items.find((i) => i.key === assigning.key)?.guestName ?? null}
            onChange={(name) => {
              setItemGuest(assigning.key, name)
              setAssigning(null)
            }}
            onAdd={addGuest}
            allowNone
          />
        )}
      </GuestDialog>
    </div>
  )
}
