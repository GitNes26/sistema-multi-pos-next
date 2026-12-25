"use client";

import { useEffect, useState } from "react";
import type { PosTransferInfo } from "@/types/pos";

export interface CheckoutQuote {
  total: number;
  tipBase?: number;
  customer: { id: string; fullName: string; points: number } | null;
  locationId: string | null;
  tipsEnabled: boolean;
  transferInfo: PosTransferInfo | null;
}

/** Pide al servidor cuánto se va a cobrar cada vez que se abre el modal de pago. */
export function useCheckoutQuote(open: boolean, url: string) {
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuote(null);
    setError("");
    let alive = true;
    fetch(url, { cache: "no-store", credentials: "include" })
      .then(async (res) => {
        const data = await res.json();
        if (!alive) return;
        if (!res.ok || !data.ok) setError(data.error ?? "No se pudo calcular el total");
        else setQuote(data);
      })
      .catch(() => alive && setError("No se pudo calcular el total. Revisa tu conexión."));
    return () => {
      alive = false;
    };
  }, [open, url]);

  return { quote, error };
}
