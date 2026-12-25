"use client";

import { useState } from "react";
import type { $Enums } from "@prisma/client";
import { ArrowLeftRight, Banknote, Check, CreditCard, Minus, Plus, Split } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money, round2 } from "@/lib/pos/money";
import { splitShares } from "@/lib/payments/split";
import { PAYMENT_METHOD_LABELS } from "@/lib/pos/config";
import { cn } from "@/lib/utils";

const QUICK: { method: $Enums.PaymentMethod; icon: typeof Banknote }[] = [
  { method: "cash", icon: Banknote },
  { method: "card", icon: CreditCard },
  { method: "transfer", icon: ArrowLeftRight },
];

interface Props {
  total: number;
  remaining: number;
  /** Referencias de los pagos ya agregados: así se sabe quién ya pagó. */
  paidBy: string[];
  initialParts?: number | null;
  /** Consumo por persona cuando el ticket trae nombres de comensales. */
  people?: { name: string; weight: number }[];
  onPay: (method: $Enums.PaymentMethod, amount: number, person: string) => void;
}

/** «Dividir la cuenta»: cada persona paga su parte con el método que quiera. */
export function SplitSection({ total, remaining, paidBy, initialParts, people = [], onPay }: Props) {
  const [open, setOpen] = useState(Boolean(initialParts && initialParts > 1));
  const [mode, setMode] = useState<"equal" | "person">("equal");
  const [parts, setParts] = useState(initialParts && initialParts > 1 ? initialParts : 2);
  const byPerson = mode === "person" && people.length > 1;
  const shares = splitShares(total, byPerson ? people.map((p) => p.weight) : parts);
  const names = byPerson ? people.map((p) => p.name) : shares.map((_, i) => `Persona ${i + 1}`);
  const isPaid = (name: string) => paidBy.some((r) => r === name || r.startsWith(`${name} ·`));
  const next = names.findIndex((name) => !isPaid(name));
  const unpaid = names.filter((name) => !isPaid(name)).length;
  // La última persona paga lo que falte (puede diferir si alguien abonó otra cantidad).
  const amount = next < 0 ? 0 : unpaid === 1 ? remaining : round2(Math.min(shares[next], remaining));

  return (
    <div className="rounded-2xl border bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-12 w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold"
      >
        <Split className="size-4 text-primary" />
        Dividir la cuenta entre personas
        <span className="ml-auto text-xs font-normal text-muted-foreground">{open ? "Ocultar" : "Mostrar"}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t px-4 py-3">
          {people.length > 1 && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              {(["equal", "person"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn("min-h-10 rounded-lg text-sm font-semibold", mode === m ? "bg-card shadow-e1" : "text-muted-foreground")}
                >
                  {m === "equal" ? "Partes iguales" : "Lo que pidió cada quien"}
                </button>
              ))}
            </div>
          )}
          {!byPerson && (
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" size="icon" aria-label="Menos personas" disabled={parts <= 2} onClick={() => setParts((n) => n - 1)}>
                <Minus className="size-4" />
              </Button>
              <span className="min-w-28 text-center text-sm font-semibold tabular-nums">{parts} personas</span>
              <Button variant="outline" size="icon" aria-label="Más personas" disabled={parts >= 20} onClick={() => setParts((n) => n + 1)}>
                <Plus className="size-4" />
              </Button>
            </div>
          )}
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {names.map((name, i) => (
              <li key={name} className={cn("flex items-center gap-2 rounded-lg border px-3 py-1.5", i === next && "border-primary bg-primary/5")}>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {isPaid(name) ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-success-ink">
                    <Check className="size-4" /> Agregado
                  </span>
                ) : (
                  <span className="font-semibold tabular-nums">{money(i === next ? amount : shares[i])}</span>
                )}
              </li>
            ))}
          </ul>
          {next >= 0 && amount > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">¿Cómo paga {names[next]}?</p>
              <div className="grid grid-cols-3 gap-2">
                {QUICK.map(({ method, icon: Icon }) => (
                  <Button key={method} variant="outline" className="h-12 min-w-0 gap-1.5 px-2" onClick={() => onPay(method, amount, names[next])}>
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{PAYMENT_METHOD_LABELS[method]}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
