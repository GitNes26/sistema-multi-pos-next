"use client"

import { CheckoutDialog, type CheckoutResult } from "@/components/payments/checkout-dialog"
import { usePosStore } from "@/stores/pos-store"
import { usePosTotals } from "@/hooks/use-pos-totals"
import { moneyToPoints } from "@/lib/pos/pricing"
import { buildSalePayload } from "@/lib/pos/checkout"
import { stationFetch } from "@/components/station/station"

interface PaymentDialogProps {
  open: boolean
  onClose: () => void
  onSuccess: (
    sale: { id: string; saleNumber: string; locationName: string; legends?: string[] },
    payload: ReturnType<typeof buildSalePayload>
  ) => void
  splitParts?: number | null
}

/** Cobro del ticket del POS: conecta el modal de pago único con el ticket en curso. */
export function PaymentDialog({ open, onClose, onSuccess, splitParts }: PaymentDialogProps) {
  const t = usePosTotals()
  const setPointsRedeemed = usePosStore((s) => s.setPointsRedeemed)
  const loyalty = usePosStore((s) => s.loyalty)
  const tipsEnabled = usePosStore((s) => s.features.tips)
  const transferInfo = usePosStore((s) => s.company.transfer)
  const products = usePosStore((s) => s.products)
  const locationId = usePosStore((s) => s.location.id)

  // Lo que pidió cada comensal, para dividir la cuenta por persona.
  const byGuest = new Map<string, number>()
  for (const item of t.items) {
    const name = item.guestName?.trim() || "Sin nombre"
    byGuest.set(name, (byGuest.get(name) ?? 0) + item.qty * item.unitPrice)
  }
  const people = [...byGuest].map(([name, weight]) => ({ name, weight }))

  const maxPoints = t.customer
    ? Math.max(0, Math.min(Math.floor(t.customer.points), Math.ceil(moneyToPoints(t.total, loyalty.pointValue))))
    : 0

  const submit = async ({ entries, changeGiven, tip, containers, deposit }: CheckoutResult) => {
    const payload = buildSalePayload(t, entries, changeGiven, tip, containers)
    if (containers.length) {
      payload.depositTotal = deposit.collected
      payload.depositPending = deposit.pendingAmount
    }
    const source = usePosStore.getState().source
    const res = await stationFetch("/api/pos/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locationId: usePosStore.getState().location.id, payload, source: source ? { type: source.type, id: source.id } : undefined }),
    })
    const data = await res.json()
    if (!data.ok) throw new Error(data.error ?? "No se pudo registrar la venta. Tu ticket sigue aquí.")
    onSuccess(data.sale, payload)
  }

  return (
    <CheckoutDialog
      open={open}
      onClose={onClose}
      title="Cobro de venta"
      submitLabel="Completar venta"
      payable={t.payable}
      tipBase={t.subtotal}
      customer={t.customer ?? null}
      locationId={locationId}
      tipsEnabled={tipsEnabled}
      transferInfo={transferInfo}
      splitParts={splitParts}
      people={people}
      points={{ redeemed: t.pointsRedeemed, redeemedValue: t.pointsRedeemedValue, pointValue: loyalty.pointValue, max: maxPoints, onApply: setPointsRedeemed }}
      containerSource={{ items: t.items, products }}
      onSubmit={submit}
    />
  )
}
