"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Check, ListPlus, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogComponent } from "@/components/ui/dialog";
import { FormCombobox } from "@/components/base/form-combobox";
import { useAuthorization } from "@/components/station/authorization";
import { swalToast } from "@/lib/swal";
import type { SaleSource } from "@/lib/pos/sale-source";

export interface ServiceOption {
  variantId: string;
  name: string;
  price: number;
}

interface Line {
  variantId: string;
  quantity: number;
}

interface Props extends SaleSource {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Lo que hay ahora. */
  current: Line[];
  options: ServiceOption[];
  /** Citas: un solo servicio, sin cantidades. */
  single?: boolean;
  /** «servicio» o «artículo». */
  noun?: string;
  onSaved: () => void;
}

const money = (n: number) => `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

/** Agregar, quitar o cambiar lo que se va a cobrar; el servidor pide la autorización. */
export function ChangeServicesDialog({ open, onOpenChange, type, id, current, options, single = false, noun = "servicio", onSaved }: Props) {
  const [lines, setLines] = useState<Line[]>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { authorizedFetch, dialog } = useAuthorization();

  useEffect(() => {
    if (!open) return;
    setLines(current);
    setError("");
    // Solo al abrir: un refresco de fondo no debe borrar lo que se está editando.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const byId = new Map(options.map((o) => [o.variantId, o]));
  const total = lines.reduce((sum, l) => sum + (byId.get(l.variantId)?.price ?? 0) * l.quantity, 0);
  const unchanged = lines.length === current.length && lines.every((l) => current.some((c) => c.variantId === l.variantId && c.quantity === l.quantity));
  const patch = (variantId: string, quantity: number) => setLines((all) => all.map((l) => (l.variantId === variantId ? { ...l, quantity } : l)));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await authorizedFetch("/api/service-changes", "POST", { type, id, items: lines }, `Cambiar ${noun}s`);
      if (!response) return;
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? "No se pudo guardar");
      swalToast("Cambio guardado en el historial");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogComponent
      open={open}
      onOpenChange={onOpenChange}
      icon={<ArrowLeftRight className="size-5 text-primary" />}
      title={single ? `Cambiar ${noun}` : `Cambiar ${noun}s`}
      description="Lo autoriza un supervisor y queda en el historial."
      className="sm:max-w-md"
      bodyClassName="space-y-3"
      footer={
        <>
          {error && (
            <p role="alert" className="mr-auto text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Volver
          </Button>
          <Button onClick={() => void save()} disabled={busy || unchanged || !lines.length}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar cambio
          </Button>
        </>
      }
    >
      {!single && (
        <ul className="space-y-1.5">
          {lines.map((line) => (
            <li key={line.variantId} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium">{byId.get(line.variantId)?.name ?? "No disponible"}</span>
              <Button size="icon" variant="ghost" aria-label="Disminuir" disabled={line.quantity <= 1} onClick={() => patch(line.variantId, line.quantity - 1)}>
                <Minus className="size-4" />
              </Button>
              <span className="w-6 text-center tabular-nums">{line.quantity}</span>
              <Button size="icon" variant="ghost" aria-label="Aumentar" disabled={line.quantity >= 99} onClick={() => patch(line.variantId, line.quantity + 1)}>
                <Plus className="size-4" />
              </Button>
              <Button size="icon" variant="ghost" aria-label="Quitar" className="text-destructive" onClick={() => setLines((all) => all.filter((l) => l.variantId !== line.variantId))}>
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <FormCombobox
        label={single ? `Nuevo ${noun}` : `Agregar ${noun}`}
        icon={<ListPlus className="size-4" />}
        value={single ? (lines[0]?.variantId ?? "") : ""}
        onChange={(value) => {
          if (!value) return;
          setLines((all) => (single ? [{ variantId: value, quantity: 1 }] : all.some((l) => l.variantId === value) ? all : [...all, { variantId: value, quantity: 1 }]));
        }}
        options={options.map((o) => ({ value: o.variantId, label: o.name, meta: money(o.price) }))}
        placeholder="Elegir…"
      />
      <p className="flex justify-between text-sm font-semibold">
        <span>Total (antes de impuestos)</span>
        <span className="tabular-nums">{money(total)}</span>
      </p>
      {dialog}
    </DialogComponent>
  );
}
