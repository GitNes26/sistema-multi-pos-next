"use client";

import { ChangeServicesDialog } from "@/components/shared/change-services-dialog";
import { useAuthorization } from "@/components/station/authorization";
import { mergeByVariant } from "@/lib/pos/sale-source";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Banknote, CalendarRange, Check, Loader2, MessageSquareText, Plus, Trash2, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { ServicePaymentDialog } from "@/components/shared/service-payment-dialog";
import { ChargeInPosButton } from "@/components/shared/charge-in-pos-button";
import { DialogComponent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormCombobox } from "@/components/base/form-combobox";
import { InputGroupField } from "@/components/base/input-group-field";
import { DatePicker } from "@/components/base/date-picker";
import { ymdToDate, dateToYmd } from "@/lib/date-input";
import { cn } from "@/lib/utils";
import { RentalLifecycle } from "./rental-lifecycle";
import {
  type RentPackage,
  type RentUnit,
  type ReservationView,
  fmtMoney,
  fromYMD,
  rangeLabel,
  STATUS_META,
  toYMD,
} from "./reservation-types";

interface CustomerRow {
  id: string;
  customerCode: string | null;
  fullName: string;
  phone: string | null;
  email: string | null;
}

// ── Nueva reservación ────────────────────────────────────────────────────────

interface LineDraft {
  key: number;
  variantId: string;
  quantity: number;
}

interface CreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Día visible (para prellenar entrega). */
  day: Date;
  units: RentUnit[];
  /** Paquetes de renta (combos) con su precio. */
  packages?: RentPackage[];
  onCreated: () => void;
}

export function ReservationCreateDialog({ open, onOpenChange, day, units, packages = [], onCreated }: CreateDialogProps) {
  const [pkgLines, setPkgLines] = useState<{ comboId: string; quantity: number }[]>([]);
  const [customerId, setCustomerId] = useState<string>("");
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [startYmd, setStartYmd] = useState("");
  const [endYmd, setEndYmd] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [notes, setNotes] = useState("");
  const [deposit, setDeposit] = useState("0");
  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [savingNew, setSavingNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const keySeq = useRef(1);

  const loadCustomers = useCallback(async (q: string) => {
    try {
      const res = await fetch(`/api/crud/customers?pageSize=100&q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (res.ok && data.ok) setCustomers(data.rows ?? []);
    } catch {
      /* silencioso */
    }
  }, []);

  // Reinicia el formulario una sola vez por apertura.
  const prevOpen = useRef(false);
  useEffect(() => {
    if (!open) prevOpen.current = false;
  }, [open]);
  useEffect(() => {
    if (!open || prevOpen.current) return;
    prevOpen.current = true;
    setError(null);
    setSaving(false);
    setNotes("");
    setDeposit("0");
    fetch("/api/reservaciones/policy", { cache: "no-store", credentials: "include" })
      .then((r) => r.json())
      .then((p) => {
        if (p.ok) setDeposit(String(p.policy.defaultDeposit ?? 0));
      })
      .catch(() => undefined);
    setCreatingNew(false);
    setNewName("");
    setNewPhone("");
    setCustomerId("");
    setCustomers([]);
    const start = new Date(day);
    start.setHours(0, 0, 0, 0);
    setStartYmd(toYMD(start));
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    setEndYmd(toYMD(end));
    setLines([{ key: keySeq.current++, variantId: "", quantity: 1 }]);
    setPkgLines([]);
    void loadCustomers("");
  }, [open, day, loadCustomers]);

  const customerOptions = useMemo(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.fullName,
        meta: c.phone ?? c.email ?? c.customerCode ?? undefined,
      })),
    [customers]
  );

  const estimated = useMemo(() => {
    let sub = 0;
    for (const line of lines) {
      const unit = units.find((u) => u.variantId === line.variantId);
      if (!unit) continue;
      sub += unit.price * Math.max(1, line.quantity);
    }
    for (const line of pkgLines) {
      const pkg = packages.find((p) => p.id === line.comboId);
      if (pkg) sub += pkg.price * line.quantity;
    }
    return { subtotal: sub, total: Math.round(sub * 1.16 * 100) / 100 };
  }, [lines, units, pkgLines, packages]);

  const patchLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const createCustomer = async () => {
    setSavingNew(true);
    setError(null);
    try {
      const res = await fetch("/api/crud/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: newName, phone: newPhone || null }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo crear el cliente");
      const row = data.row as CustomerRow;
      setCustomers((prev) => [row, ...prev.filter((c) => c.id !== row.id)]);
      setCustomerId(row.id);
      setCreatingNew(false);
      toast.success("Cliente creado");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el cliente");
    } finally {
      setSavingNew(false);
    }
  };

  const submit = async () => {
    setError(null);
    if (!customerId) return setError("Selecciona o crea el cliente");
    const items = lines
      .filter((l) => l.variantId)
      .map((l) => ({ variantId: l.variantId, quantity: l.quantity }));
    if (items.length === 0 && pkgLines.length === 0) return setError("Agrega al menos un artículo o paquete a la renta");
    const startsAt = fromYMD(startYmd);
    const endsAt = fromYMD(endYmd);
    if (endsAt.getTime() <= startsAt.getTime()) {
      return setError("La fecha de regreso debe ser posterior a la de entrega");
    }
    setSaving(true);
    try {
      const res = await fetch("/api/reservaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          items,
          packages: pkgLines,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          notes: notes || null,
          depositAmount: deposit === "" ? 0 : Number(deposit),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo crear la reservación");
      toast.success("Reservación creada");
      onCreated();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la reservación");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogComponent
      open={open}
      onOpenChange={onOpenChange}
      icon={<CalendarRange className="size-5 text-primary" />}
      title="Nueva reservación"
      description="Período de la renta y artículos por unidad. Se valida la disponibilidad de cada día."
      dataGuide="reservation-dialog"
      className="sm:max-w-xl"
      bodyClassName="space-y-4"
      footer={
        <>
          {error && <p className="mr-auto text-sm font-medium text-destructive">{error}</p>}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <CalendarRange className="size-4" />}
            Reservar
          </Button>
        </>
      }
    >
      <FormCombobox
        label="Cliente"
        required
        value={customerId}
        onChange={setCustomerId}
        onCreate={() => setCreatingNew((v) => !v)}
        options={customerOptions}
        placeholder="Buscar o crear cliente…"
        searchPlaceholder="Nombre, teléfono o nº de cliente…"
        onSync={async () => void loadCustomers("")}
      />
      {creatingNew && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-muted/40 p-2.5">
          <div className="min-w-40 flex-1">
            <InputGroupField label="Nombre completo" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ana Torres" />
          </div>
          <div className="w-36">
            <InputGroupField label="Teléfono" type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="55…" />
          </div>
          <Button size="sm" onClick={() => void createCustomer()} disabled={savingNew || !newName.trim()}>
            {savingNew ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Crear
          </Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <DatePicker label="Entrega" required value={startYmd ? fromYMD(startYmd) : null} onChange={(value) => setStartYmd(value ? toYMD(value) : "")} clearable={false} />
        <DatePicker label="Regreso" required value={endYmd ? fromYMD(endYmd) : null} onChange={(value) => setEndYmd(value ? toYMD(value) : "")} clearable={false} disabledBefore={startYmd ? fromYMD(startYmd) : undefined} />
      </div>

      {packages.length > 0 && (
        <div className="space-y-2">
          <FormCombobox
            label="Paquete"
            value=""
            onChange={(value) => value && setPkgLines((prev) => prev.some((p) => p.comboId === value) ? prev.map((p) => (p.comboId === value ? { ...p, quantity: p.quantity + 1 } : p)) : [...prev, { comboId: value, quantity: 1 }])}
            options={packages.map((pkg) => ({ value: pkg.id, label: pkg.name, meta: `${pkg.items.map((i) => `${i.quantity}× ${i.name}`).join(" + ")} · ${fmtMoney(pkg.price)}` }))}
            placeholder="Agregar un paquete…"
            helper="Un paquete suma sus artículos a la renta con el precio del paquete."
          />
          {pkgLines.map((line) => {
            const pkg = packages.find((p) => p.id === line.comboId);
            if (!pkg) return null;
            return (
              <div key={line.comboId} className="flex items-center gap-2 rounded-xl border bg-card p-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{pkg.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{pkg.items.map((i) => `${i.quantity * line.quantity}× ${i.name}`).join(" + ")}</p>
                </div>
                <div className="w-20">
                  <InputGroupField label="Cant." type="number" min={1} max={100} value={line.quantity} onChange={(e) => { const v = Math.round(Number(e.target.value)); setPkgLines((prev) => prev.map((p) => (p.comboId === line.comboId ? { ...p, quantity: Number.isFinite(v) ? Math.min(100, Math.max(1, v)) : 1 } : p))); }} />
                </div>
                <p className="text-xs font-semibold text-muted-foreground">{fmtMoney(pkg.price * line.quantity)}</p>
                <Button variant="ghost" size="icon" className="text-destructive" aria-label="Quitar paquete" onClick={() => setPkgLines((prev) => prev.filter((p) => p.comboId !== line.comboId))}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2">
        <Label className="text-xs">Artículos a rentar</Label>
        {lines.map((line) => {
          const unit = units.find((u) => u.variantId === line.variantId);
          return (
            <div key={line.key} className="flex items-end gap-2 rounded-xl border bg-card p-2.5">
              <div className="min-w-0 flex-1">
                <FormCombobox label="Artículo" required value={line.variantId} onChange={(value) => patchLine(line.key, { variantId: value, quantity: 1 })} options={units.map((item) => ({ value: item.variantId, label: item.name, meta: `${item.totalUnits} disponibles · ${fmtMoney(item.price)}` }))} placeholder="Seleccionar artículo…" />
              </div>
              <div className="w-24">
                <InputGroupField label="Unidades"
                  type="number"
                  min={1}
                  max={unit?.totalUnits ?? 1}
                  value={line.quantity}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    const max = unit?.totalUnits ?? 1;
                    patchLine(line.key, { quantity: Number.isFinite(v) ? Math.min(max, Math.max(1, v)) : 1 });
                  }}
                />
              </div>
              {unit && (
                <p className="pb-1 text-xs font-semibold text-muted-foreground">
                  {fmtMoney(unit.price * line.quantity)}
                </p>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                disabled={lines.length === 1}
                aria-label="Quitar artículo"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          );
        })}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setLines((prev) => [...prev, { key: keySeq.current++, variantId: "", quantity: 1 }])}
        >
          <Plus className="size-4" /> Agregar artículo
        </Button>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2 text-sm">
        <span className="text-muted-foreground">
          Subtotal {fmtMoney(estimated.subtotal)} · IVA {fmtMoney(estimated.total - estimated.subtotal)}
        </span>
        <span className="text-base font-bold">
          Total estimado {fmtMoney(estimated.total)}
        </span>
      </div>

      <InputGroupField
        label="Depósito en garantía"
        type="number"
        min="0"
        step="0.01"
        value={deposit}
        onChange={(e) => setDeposit(e.target.value)}
        hint="Se retiene hasta devolver el equipo y cubre retrasos o daños. 0 = sin depósito."
      />

      <div>
        <Label className="text-xs">Notas</Label>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej. entrega en domicilio, montaje incluido…"
          rows={2}
        />
      </div>
    </DialogComponent>
  );
}

// ── Detalle + acciones + checkout ────────────────────────────────────────────

interface DetailDialogProps {
  reservation: ReservationView | null;
  canManage: boolean;
  /** Artículos rentables, para cambiar los de la reservación. */
  units?: RentUnit[];
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

export function ReservationDetailDialog({ reservation, canManage, units = [], onOpenChange, onChanged }: DetailDialogProps) {
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const [events, setEvents] = useState<{ id: string; detail: string | null; actorName: string | null; createdAt: string }[]>([]);
  const { authorizedFetch, dialog: authorizationDialog } = useAuthorization();
  const reservationId = reservation?.id;
  useEffect(() => {
    setEvents([]);
    if (!reservationId) return;
    void fetch(`/api/reservaciones/${reservationId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => d.ok && setEvents(d.events))
      .catch(() => undefined);
  }, [reservationId]);
  const [error, setError] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [result, setResult] = useState<{ saleNumber: string; total: number } | null>(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [startYmd, setStartYmd] = useState("");
  const [endYmd, setEndYmd] = useState("");

  useEffect(() => {
    if (!reservation) return;
    setError(null);
    setResult(null);
    setCheckingOut(false);
    setRescheduling(false);
    setStartYmd(toYMD(new Date(reservation.startsAt)));
    setEndYmd(toYMD(new Date(reservation.endsAt)));
  }, [reservation]);

  if (!reservation) return null;
  const meta = STATUS_META[reservation.status];
  const editable =
    canManage && reservation.status !== "completed" && reservation.status !== "cancelled";

  const act = async (status: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await authorizedFetch(`/api/reservaciones/${reservation.id}`, "PATCH", { status }, "Cancelar la reservación");
      if (!res) return;
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo actualizar");
      toast.success(status === "confirmed" ? "Reservación confirmada" : "Reservación cancelada");
      onChanged();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar");
    } finally {
      setBusy(false);
    }
  };

  const saveReschedule = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/reservaciones/${reservation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startsAt: fromYMD(startYmd).toISOString(), endsAt: fromYMD(endYmd).toISOString() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo reprogramar");
      toast.success("Reservación reprogramada");
      onChanged();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo reprogramar");
    } finally {
      setBusy(false);
    }
  };


  return (
    <DialogComponent
      open={Boolean(reservation)}
      onOpenChange={onOpenChange}
      icon={<UserRound className="size-5 text-primary" />}
      title={reservation.customer?.fullName ?? "Cliente sin nombre"}
      description={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold", meta.chip)}>
            <span className={cn("size-1.5 rounded-full", meta.dot)} />
            {meta.label}
          </span>
          <span className="text-muted-foreground">{rangeLabel(reservation.startsAt, reservation.endsAt)}</span>
        </span>
      }
      className="sm:max-w-md"
      bodyClassName="space-y-4"
      footer={
        <>
          {error && <p className="mr-auto text-sm font-medium text-destructive">{error}</p>}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </>
      }
    >
      <div className="space-y-1.5 rounded-xl border bg-muted/30 p-3">
        {reservation.items.map((it) => (
          <div key={it.variantId} className="flex items-center justify-between text-sm">
            <span>
              {it.name} <span className="text-muted-foreground">× {it.quantity}</span>
            </span>
            <span className="font-semibold">{fmtMoney(it.lineTotal)}</span>
          </div>
        ))}
        {(reservation.packageDiscount ?? 0) > 0 && (
          <div className="flex items-center justify-between text-sm text-success-ink">
            <span>Paquete: {reservation.packageNote}</span>
            <span>−{fmtMoney(reservation.packageDiscount ?? 0)}</span>
          </div>
        )}
        <div className="flex items-center justify-between border-t pt-1.5 text-sm font-bold">
          <span>Total</span>
          <span>{fmtMoney(reservation.total)}</span>
        </div>
        <p className="pt-0.5 text-xs text-muted-foreground">
          Tel: {reservation.customer?.phone ?? "—"}
        </p>
        {reservation.notes && (
          <p className="flex items-start gap-1.5 rounded-lg bg-background p-2 text-xs">
            <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <span>{reservation.notes}</span>
          </p>
        )}
      </div>

      {editable && (
        <Button variant="outline" className="w-full" onClick={() => setChanging(true)} disabled={busy}>
          <ArrowLeftRight className="size-4" /> Cambiar artículos
        </Button>
      )}
      <ChangeServicesDialog
        open={changing}
        onOpenChange={setChanging}
        type="reservation"
        id={reservation.id}
        noun="artículo"
        current={mergeByVariant(reservation.items)}
        options={units.map((u) => ({ variantId: u.variantId, name: u.name, price: u.price }))}
        onSaved={() => {
          onChanged();
          onOpenChange(false);
        }}
      />
      {authorizationDialog}
      {events.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">Historial</p>
          <ol className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
            {events.map((e) => (
              <li key={e.id}>
                <p className="font-medium">{e.detail}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(e.createdAt).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  {e.actorName ? ` · ${e.actorName}` : ""}
                </p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Reprogramar */}
      {editable && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Reprogramar</p>
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => setRescheduling((v) => !v)}
            >
              {rescheduling ? "Ocultar" : "Cambiar fechas"}
            </button>
          </div>
          {rescheduling && (
            <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-muted/30 p-3">
              <div>
                <DatePicker required label="Entrega" value={ymdToDate(startYmd)} onChange={(d) => setStartYmd(dateToYmd(d))} />
              </div>
              <div>
                <DatePicker required label="Regreso" value={ymdToDate(endYmd)} onChange={(d) => setEndYmd(dateToYmd(d))} />
              </div>
              <Button size="sm" onClick={() => void saveReschedule()} disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                Guardar
              </Button>
            </div>
          )}
        </div>
      )}

      {result ? (
        <p className="flex items-center gap-1.5 rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success-ink">
          <Check className="size-4" /> Venta {result.saleNumber} por {fmtMoney(result.total)} registrada.
        </p>
      ) : reservation.saleId ? (
        <p className="rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success-ink">
          Reservación cobrada: venta registrada con puntos para el cliente.
        </p>
      ) : null}
      <ServicePaymentDialog
        open={checkingOut}
        onOpenChange={setCheckingOut}
        title="Cobrar renta"
        description={reservation.customer?.fullName ?? "Cliente de mostrador"}
        url={`/api/reservaciones/${reservation.id}/checkout`}
        onPaid={(paid) => {
          setResult(paid);
          onChanged();
        }}
      />

      <RentalLifecycle reservation={reservation} canManage={canManage} onChanged={onChanged} />

      {/* Acciones de estatus */}
      {canManage && reservation.status === "pending" && (
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1 text-destructive" onClick={() => void act("cancelled")} disabled={busy}>
            <X className="size-4" /> Cancelar
          </Button>
          <Button className="flex-1" onClick={() => void act("confirmed")} disabled={busy}>
            <Check className="size-4" /> Confirmar
          </Button>
        </div>
      )}
      {canManage && reservation.status === "confirmed" && (
        <div className="flex gap-2">
          <Button variant="outline" className="text-destructive" onClick={() => void act("cancelled")} disabled={busy}>
            <X className="size-4" /> Cancelar
          </Button>
          <Button className="flex-1" onClick={() => setCheckingOut(true)} disabled={busy}>
            <Banknote className="size-4" /> Cobrar
          </Button>
        </div>
      )}
      {canManage && reservation.status === "confirmed" && <ChargeInPosButton type="reservation" id={reservation.id} className="w-full" />}
    </DialogComponent>
  );
}
