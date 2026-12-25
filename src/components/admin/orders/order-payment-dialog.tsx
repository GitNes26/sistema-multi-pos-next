"use client";

import { CheckoutDialog, type CheckoutResult } from "@/components/payments/checkout-dialog";
import { useCheckoutQuote } from "@/components/payments/use-checkout-quote";
import { ordersApi, type OrderDetail } from "@/lib/orders/client";

// Cobro en tienda de un pedido pendiente (recoger o recibir), con el modal de pago único.

interface OrderPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: OrderDetail;
  onPaid: () => void;
}

export function OrderPaymentDialog({ open, onOpenChange, order, onPaid }: OrderPaymentDialogProps) {
  const { quote, error } = useCheckoutQuote(open, `/api/orders/${order.id}/pay`);

  const people = new Map<string, number>();
  for (const item of order.items) {
    const name = item.guestName?.trim() || "Sin nombre";
    people.set(name, (people.get(name) ?? 0) + item.lineTotal);
  }

  const submit = async ({ entries, tip }: CheckoutResult) => {
    await ordersApi.payOrder(order.id, { payments: entries.length ? entries : undefined, tip });
    onPaid();
    onOpenChange(false);
  };

  return (
    <CheckoutDialog
      open={open}
      onClose={() => onOpenChange(false)}
      title={`Cobrar pedido #${order.orderNumber}`}
      subtitle={order.customerName ?? "Cliente"}
      submitLabel="Cobrar"
      payable={quote?.total ?? null}
      tipBase={quote?.tipBase ?? 0}
      customer={quote?.customer ?? null}
      locationId={quote?.locationId ?? null}
      tipsEnabled={quote?.tipsEnabled ?? false}
      transferInfo={quote?.transferInfo}
      people={[...people].map(([name, weight]) => ({ name, weight }))}
      loadError={error}
      onSubmit={submit}
    />
  );
}
