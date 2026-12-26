"use client";

import { ChangeServicesDialog, type ServiceOption } from "@/components/shared/change-services-dialog";
import { useAuthorization } from "@/components/station/authorization";
import { mergeByVariant } from "@/lib/pos/sale-source";
import { stationFetch } from "@/components/station/station";
import { Expandable } from "@/components/ui/expandable"
import { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, Banknote, Car, Check, ClipboardCheck, History, KeyRound, MapPin, MessageSquareText, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { ServicePaymentDialog } from "@/components/shared/service-payment-dialog";
import { ChargeInPosButton } from "@/components/shared/charge-in-pos-button";
import { DialogComponent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormCombobox } from "@/components/base/form-combobox";
import { InputGroupField } from "@/components/base/input-group-field";
import { swalToast } from "@/lib/swal";
import { TextareaField } from "@/components/base/textarea-field";
import { cn } from "@/lib/utils";
import { EVENT_LABEL, elapsed, money, type Flow, type OrderEvent, type ServiceOrder } from "./types";
import { ChecklistRunDialog, type ChecklistRun, type ChecklistTemplate } from "./checklist-run-dialog";

const STATUS_LABEL: Record<ServiceOrder["status"], string> = { open: "En proceso", ready: "Lista para entregar", delivered: "Entregada", cancelled: "Cancelada" };

export function ServiceOrderDetailDialog({
  order,
  flow,
  canManage,
  onOpenChange,
  onChanged,
}: {
  order: ServiceOrder | null;
  flow: Flow | null;
  canManage: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [changing, setChanging] = useState(false);
  /** `null` = no se está cancelando; el texto es el motivo. */
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [options, setOptions] = useState<ServiceOption[]>([]);
  const { authorizedFetch, dialog: authorizationDialog } = useAuthorization();
  const [keyTag, setKeyTag] = useState("");
  const [stations, setStations] = useState<{ id: string; name: string }[]>([]);
  const [events, setEvents] = useState<OrderEvent[] | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [receipt, setReceipt] = useState<{ saleNumber: string; total: number } | null>(null);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [runs, setRuns] = useState<Record<string, ChecklistRun>>({});
  const [reviewPhase, setReviewPhase] = useState<string | null>(null);

  const orderId = order?.id;
  const loadHistory = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/service-orders/${id}`, { cache: "no-store", credentials: "include" });
      const data = await res.json();
      if (res.ok && data.ok) setEvents(data.events);
    } catch {
      /* el historial es de consulta */
    }
  }, []);

  const loadChecklists = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/service-orders/${id}/checklists`, { cache: "no-store", credentials: "include" });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTemplates(data.templates);
        setRuns(data.runs);
      }
    } catch {
      /* las revisiones son opcionales: si falla, no se muestran */
    }
  }, []);

  useEffect(() => {
    if (!orderId) return;
    setError(null);
    setReviewPhase(null);
    setCancelReason(null);
    setTemplates([]);
    setRuns({});
    void loadChecklists(orderId);
    setReceipt(null);
    setShowHistory(false);
    setEvents(null);
    void loadHistory(orderId);
    fetch("/api/crud/stations?pageSize=100")
      .then((r) => r.json())
      .then((d) => setStations((d.rows ?? []).filter((s: { isActive?: boolean }) => s.isActive !== false)))
      .catch(() => setStations([]));
  }, [orderId, loadHistory, loadChecklists]);
  useEffect(() => {
    setKeyTag(order?.keyTag ?? "");
  }, [order?.keyTag, orderId]);
  // Cada cambio (propio o de otra pantalla) refresca el historial abierto.
  const updatedAt = order ? `${order.stage.id}:${order.status}:${order.station?.id ?? ""}:${order.keyTag ?? ""}` : "";
  useEffect(() => {
    if (orderId && showHistory) void loadHistory(orderId);
  }, [updatedAt, orderId, showHistory, loadHistory]);

  if (!order) return null;
  const closed = order.status === "delivered" || order.status === "cancelled";
  const editable = canManage && !closed;

  const patch = async (body: Record<string, unknown>, okMessage?: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await stationFetch(`/api/service-orders/${order.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo guardar");
      if (okMessage) toast.success(okMessage);
      onChanged();
      void loadHistory(order.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const openChange = async () => {
    const data = await fetch("/api/service-orders/catalog", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null);
    if (!data?.ok) return setError("No se pudo cargar la lista de servicios");
    const list: ServiceOption[] = (data.services as { variantId: string; name: string; variantName?: string | null; price: number }[]).map((s) => ({
      variantId: s.variantId,
      name: s.variantName && s.variantName !== "Default" && !s.name.includes(s.variantName) ? `${s.name} · ${s.variantName}` : s.name,
      price: s.price,
    }));
    // Lo que ya tiene la orden se muestra aunque hoy esté desactivado.
    for (const item of order.items) if (!list.some((o) => o.variantId === item.variantId)) list.push({ variantId: item.variantId, name: item.productName, price: item.unitPrice });
    setOptions(list);
    setChanging(true);
  };

  const cancel = async () => {
    const reason = (cancelReason ?? "").trim();
    if (!reason) return;
    setCancelReason(null);
    setBusy(true);
    setError(null);
    try {
      const res = await authorizedFetch(`/api/service-orders/${order.id}`, "PATCH", { cancel: true, reason }, `Cancelar la orden #${order.number}`);
      if (!res) return;
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo cancelar");
      swalToast("Orden cancelada");
      onChanged();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cancelar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogComponent
      open={Boolean(order)}
      onOpenChange={onOpenChange}
      icon={order?.asset ? <Car className="size-5 text-primary" /> : <ClipboardCheck className="size-5 text-primary" />}
      title={`Orden #${order.number}`}
      description={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", order.status === "ready" ? "bg-success/15 text-success-ink" : order.status === "cancelled" ? "bg-destructive/10 text-destructive" : "bg-muted")}>{STATUS_LABEL[order.status]}</span>
          <span className="text-muted-foreground">Recibida hace {elapsed(order.createdAt)}</span>
        </span>
      }
      className="sm:max-w-lg"
      bodyClassName="space-y-4"
      footer={
        <>
          {error && <p className="mr-auto text-sm font-medium text-destructive">{error}</p>}
          {editable && (
            <Button variant="outline" className="text-destructive" onClick={() => setCancelReason("")} disabled={busy}>
              <X className="size-4" /> Cancelar orden
            </Button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Cliente</p>
          <p className="font-semibold">{order.customer?.fullName ?? "Cliente de mostrador"}</p>
          {order.customer?.phone && <p className="text-xs text-muted-foreground">{order.customer.phone}</p>}
        </div>
        {order.asset && (
          <div>
            <p className="text-xs text-muted-foreground">Vehículo</p>
            <p className="font-semibold">{order.asset.label}</p>
            <p className="text-xs text-muted-foreground">{[order.asset.reference, order.asset.size].filter(Boolean).join(" · ")}</p>
          </div>
        )}
        <ul className="col-span-2 space-y-0.5 border-t pt-2">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span>
                {i.quantity > 1 ? `${i.quantity}× ` : ""}
                {i.productName}
                {i.variantName ? ` · ${i.variantName}` : ""}
              </span>
              <span className="tabular-nums">{money(i.lineTotal)}</span>
            </li>
          ))}
          <li className="flex justify-between border-t pt-1 font-semibold">
            <span>Total (antes de impuestos)</span>
            <span className="tabular-nums">{money(order.total)}</span>
          </li>
        </ul>
        {order.indications && (
          <div className="col-span-2 flex items-start gap-1.5 rounded-lg bg-background p-2 text-xs">
            <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <span>{order.indications}</span>
          </div>
        )}
      </div>

      {flow && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">Etapa</p>
          <div className="flex flex-wrap gap-1.5">
            {flow.stages.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={!editable || busy || s.id === order.stage.id}
                onClick={() => void patch({ stageId: s.id })}
                className={cn("press rounded-full border px-3 py-1.5 text-sm", s.id === order.stage.id ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted/50 disabled:opacity-60")}
                aria-pressed={s.id === order.stage.id}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {editable && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormCombobox
            label="Lugar de atención"
            value={order.station?.id ?? ""}
            onChange={(id) => void patch({ stationId: id }, "Lugar actualizado")}
            onClear={() => void patch({ stationId: null }, "Lugar quitado")}
            options={stations.map((s) => ({ value: s.id, label: s.name }))}
            placeholder="Sin lugar"
            icon={<MapPin className="size-4" />}
            disabled={busy}
          />
          <div className="flex items-end gap-2">
            <InputGroupField label="Llavero o gancho" value={keyTag} onChange={(e) => setKeyTag(e.target.value)} leftIcon={<KeyRound className="size-4" />} maxLength={20} containerClassName="flex-1" />
            <Button variant="outline" size="icon" aria-label="Guardar llavero" disabled={busy || keyTag.trim().toUpperCase() === (order.keyTag ?? "")} onClick={() => void patch({ keyTag }, "Llavero actualizado")}>
              <Check className="size-4" />
            </Button>
          </div>
        </div>
      )}
      {!editable && (order.station || order.keyTag) && (
        <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
          {order.station && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" /> {order.station.name}
            </span>
          )}
          {order.keyTag && (
            <span className="inline-flex items-center gap-1">
              <KeyRound className="size-3.5" /> {order.keyTag}
            </span>
          )}
        </p>
      )}
      {order.employee && (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <UserRound className="size-3.5" /> Atiende {order.employee.fullName}
        </p>
      )}

      {templates.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">Revisiones</p>
          <ul className="space-y-1.5">
            {templates.map((t) => {
              const run = runs[t.phase];
              const issues = run ? run.items.filter((i) => i.status === "issue").length : 0;
              return (
                <li key={t.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-medium">
                      <ClipboardCheck className="size-4 shrink-0 text-muted-foreground" /> <span className="truncate">{t.name}</span>
                    </span>
                    <span className={cn("block text-xs", run ? (issues ? "text-destructive" : "text-success-ink") : t.isRequired ? "text-warning-ink" : "text-muted-foreground")}>
                      {run ? (issues ? `${issues} ${issues === 1 ? "problema" : "problemas"} registrado${issues === 1 ? "" : "s"}` : "Hecha, sin problemas") : t.isRequired ? "Pendiente · obligatoria" : "Pendiente"}
                    </span>
                  </span>
                  <Button size="sm" variant={run ? "outline" : "default"} onClick={() => setReviewPhase(t.phase)} disabled={busy}>
                    {run ? "Ver" : "Hacer revisión"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <ChecklistRunDialog
        open={reviewPhase !== null}
        onOpenChange={(o) => !o && setReviewPhase(null)}
        orderId={order.id}
        template={templates.find((t) => t.phase === reviewPhase) ?? null}
        lastRun={reviewPhase ? (runs[reviewPhase] ?? null) : null}
        canManage={editable}
        onSaved={() => {
          void loadChecklists(order.id);
          void loadHistory(order.id);
        }}
      />

      {editable && (
        <Button variant="outline" className="w-full" onClick={() => void openChange()} disabled={busy}>
          <ArrowLeftRight className="size-4" /> Cambiar servicios
        </Button>
      )}
      <ChangeServicesDialog
        open={changing}
        onOpenChange={setChanging}
        type="service_order"
        id={order.id}
        current={mergeByVariant(order.items)}
        options={options}
        onSaved={() => {
          onChanged();
          void loadHistory(order.id);
        }}
      />
      {authorizationDialog}
      <DialogComponent
        open={cancelReason !== null}
        onOpenChange={(open) => !open && setCancelReason(null)}
        icon={<X className="size-5 text-destructive" />}
        title={`Cancelar la orden #${order.number}`}
        description="Se libera el lugar y queda en el historial."
        className="sm:max-w-sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelReason(null)}>
              Volver
            </Button>
            <Button variant="destructive" onClick={() => void cancel()} disabled={busy || !cancelReason?.trim()}>
              Cancelar orden
            </Button>
          </>
        }
      >
        <TextareaField
          label="Motivo"
          required
          autoFocus
          rows={2}
          maxLength={180}
          placeholder="Por ejemplo: el cliente se fue"
          value={cancelReason ?? ""}
          onChange={(e) => setCancelReason(e.target.value)}
        />
      </DialogComponent>

      {canManage && order.status === "ready" && (
        <Button size="lg" className="w-full" onClick={() => setPaying(true)} disabled={busy}>
          <Banknote className="size-4" /> Cobrar y entregar
        </Button>
      )}
      {canManage && order.status === "ready" && <ChargeInPosButton type="service_order" id={order.id} className="w-full" />}
      <ServicePaymentDialog
        open={paying}
        onOpenChange={setPaying}
        title={`Cobrar orden #${order.number}`}
        description={order.customer?.fullName ?? "Cliente de mostrador"}
        url={`/api/service-orders/${order.id}/checkout`}
        onPaid={(paid) => {
          setReceipt(paid);
          onChanged();
          void loadHistory(order.id);
        }}
      />
      {receipt && (
        <p className="flex items-center gap-1.5 rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success-ink">
          <Check className="size-4" /> Venta {receipt.saleNumber} por {money(receipt.total)} registrada.
        </p>
      )}
      {order.status === "delivered" && !receipt && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success-ink">Orden cobrada y entregada: la venta ya quedó ligada con puntos para el cliente.</p>}

      <div className="space-y-2">
        <button type="button" className="flex w-full items-center justify-between text-sm font-semibold" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}>
          <span className="inline-flex items-center gap-1.5">
            <History className="size-4" /> Historial{events ? ` (${events.length})` : ""}
          </span>
          <span className="text-xs font-medium text-primary">{showHistory ? "Ocultar" : "Ver"}</span>
        </button>
        <Expandable open={showHistory}>
          <ol className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
            {events === null ? (
              <li className="text-muted-foreground">Cargando…</li>
            ) : events.length === 0 ? (
              <li className="text-muted-foreground">Sin movimientos registrados.</li>
            ) : (
              events.map((e) => (
                <li key={e.id} className="space-y-0.5">
                  <p className="font-medium">
                    {EVENT_LABEL[e.type] ?? e.type}
                    {e.detail ? `: ${e.detail}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(e.at).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    {e.actor ? ` · ${e.actor}` : " · Automático"}
                  </p>
                </li>
              ))
            )}
          </ol>
        </Expandable>
      </div>
    </DialogComponent>
  );
}
