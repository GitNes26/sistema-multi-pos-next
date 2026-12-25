"use client";

import { toast } from "sonner";
import { CheckoutDialog, type CheckoutResult } from "@/components/payments/checkout-dialog";
import { useCheckoutQuote } from "@/components/payments/use-checkout-quote";
import { stationFetch } from "@/components/station/station";
import { money } from "@/lib/pos/money";

export interface ServiceReceipt {
  saleNumber: string;
  total: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** API de cobro: GET devuelve el total, POST registra los pagos. */
  url: string;
  onPaid: (receipt: ServiceReceipt) => void;
}

/** Cobro de servicios y rentas con el mismo modal de pago del POS. */
export function ServicePaymentDialog({ open, onOpenChange, title, description, url, onPaid }: Props) {
  const { quote, error } = useCheckoutQuote(open, url);

  const submit = async ({ entries, tip }: CheckoutResult) => {
    const res = await stationFetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      // Sin pagos solo ocurre cuando no hay nada que cobrar.
      body: JSON.stringify({ payments: entries.length ? entries : undefined, tip }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo cobrar");
    if (data.change > 0) toast.success(`Cobrado. Entrega ${money(data.change)} de cambio`, { duration: 10000 });
    else toast.success("Cobro registrado");
    if (data.inCashCut === false) toast.warning("No había caja abierta: este cobro no entrará al corte de caja", { duration: 10000 });
    onPaid({ saleNumber: data.saleNumber, total: data.total });
    onOpenChange(false);
  };

  return (
    <CheckoutDialog
      open={open}
      onClose={() => onOpenChange(false)}
      title={title}
      subtitle={description}
      submitLabel="Cobrar"
      payable={quote?.total ?? null}
      tipBase={quote?.total ?? 0}
      customer={quote?.customer ?? null}
      locationId={quote?.locationId ?? null}
      tipsEnabled={quote?.tipsEnabled ?? false}
      transferInfo={quote?.transferInfo}
      loadError={error}
      onSubmit={submit}
    />
  );
}
