"use client";

import { matchesSearch } from "@/lib/search"
import { ReturnStatusPill, ReturnTypePill } from "@/components/shared/status-pills";
import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle,
  Eye,
  Copy,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  Tag,
  Ticket,
  Undo2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DialogComponent } from "@/components/ui/dialog";
import { InputGroupField } from "@/components/base/input-group-field";
import { DatePicker } from "@/components/base/date-picker";
import { FormCombobox } from "@/components/base/form-combobox";
import { salesApi, crudApi, type SaleReturnWithSale, type SaleReturnDetail } from "@/lib/api";
import type { ComboboxOption } from "@/components/base/form-combobox";
import { swalError, swalConfirm } from "@/lib/swal";
import { toast } from "sonner";
import { money, qty } from "@/lib/pos/money";
import { RefundCompletionDialog } from "./refund-completion-dialog";
import { SlideToPay } from "@/components/shared/slide-to-pay";
import { ClearFiltersButton } from "@/components/base/clear-filters-button"
import { WhatsAppTicketButton } from "@/components/shared/whatsapp-ticket-button";

const REFUND_METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  wallet: "Wallet",
  transfer: "Transferencia",
  other: "Otro medio",
};

interface Props {
  canView: boolean;
  canManage: boolean;
}

export function ReturnsTab({ canView, canManage }: Props) {
  const [rows, setRows] = useState<SaleReturnWithSale[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState({
    status: "",
    returnType: "",
    locationId: "",
    from: "" as string | undefined,
    to: "" as string | undefined,
  });
  const [detail, setDetail] = useState<SaleReturnDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [locations, setLocations] = useState<ComboboxOption[]>([]);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundDetail, setRefundDetail] = useState<SaleReturnDetail | null>(null);
  // Cupón recién emitido: se muestra el código y se ofrece imprimir el ticket completo.
  const [couponResult, setCouponResult] = useState<SaleReturnDetail | null>(null);

  useEffect(() => {
    setPage(1);
  }, [filters, q]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salesApi.listReturns({
        page,
        pageSize,
        status: filters.status || undefined,
        returnType: filters.returnType || undefined,
        locationId: filters.locationId || undefined,
        from: filters.from,
        to: filters.to,
      });
      const allRows = res.rows ?? [];
      // Client-side search by folio or customer name
      const filtered = q.trim()
        ? allRows.filter((r) => {
            const search = q.toLowerCase();
            return (
              matchesSearch(r.id, search) ||
              matchesSearch(r.sale?.customer?.fullName, search) ||
              String(r.sale?.locationSaleNumber ?? "").includes(search)
            );
          })
        : allRows;
      setRows(filtered);
      setTotal(res.total ?? 0);
    } catch (err) {
      swalError("No se pudieron cargar las devoluciones", err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filters, q]);

  useEffect(() => {
    if (canView) load();
  }, [canView, load]);

  useEffect(() => {
    crudApi.list("locations", { pageSize: 250 })
      .then((r) => setLocations(r.rows.filter((x) => x.isActive !== false && x.active !== false).map((x) => ({ value: String(x.id), label: String(x.name) }))))
      .catch((err) => console.error("[returns-tab] Error cargando sucursales:", err));
  }, []);

  const openDetail = async (row: SaleReturnWithSale) => {
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      const res = await salesApi.returnDetail(row.id);
      setDetail(res.return);
    } catch (err) {
      swalError("Error", err instanceof Error ? err.message : undefined);
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleApprove = async (returnId: string, alreadyConfirmed = false) => {
    if (!alreadyConfirmed) {
      const ok = await swalConfirm("¿Aprobar devolución?", "Se marcará como aprobada y quedará lista para procesar.");
      if (!ok) return;
    }
    setActionBusy(returnId);
    try {
      await salesApi.approveReturn(returnId);
      toast.success("Devolución aprobada");
      load();
      if (detail?.id === returnId) {
        const res = await salesApi.returnDetail(returnId);
        setDetail(res.return);
      }
    } catch (err) {
      swalError("Error", err instanceof Error ? err.message : undefined);
    } finally {
      setActionBusy(null);
    }
  };

  const handleReject = async (returnId: string) => {
    const ok = await swalConfirm("¿Rechazar devolución?", "Esta acción no se puede deshacer.");
    if (!ok) return;
    setActionBusy(returnId);
    try {
      await salesApi.rejectReturn(returnId);
      toast.success("Devolución rechazada");
      load();
      if (detail?.id === returnId) {
        const res = await salesApi.returnDetail(returnId);
        setDetail(res.return);
      }
    } catch (err) {
      swalError("Error", err instanceof Error ? err.message : undefined);
    } finally {
      setActionBusy(null);
    }
  };

  const handleComplete = async (returnId: string) => {
    let target = detail?.id === returnId ? detail : null;
    if (!target) {
      setActionBusy(returnId);
      try {
        target = (await salesApi.returnDetail(returnId)).return;
      } catch (err) {
        swalError("Error", err instanceof Error ? err.message : undefined);
        setActionBusy(null);
        return;
      }
      setActionBusy(null);
    }
    if (target.returnType === "refund" || (target.returnType === "exchange" && ((target.settlement?.due ?? 0) > 0 || (target.settlement?.extra ?? 0) > 0))) {
      setRefundDetail(target);
      setRefundOpen(true);
      return;
    }
    const ok = await swalConfirm(
      "¿Procesar devolución?",
      "Se aplicará el reembolso/bonificación y se reestacionará el inventario."
    );
    if (!ok) return;
    setActionBusy(returnId);
    try {
      await salesApi.completeReturn(returnId);
      toast.success("Devolución procesada");
      load();
      const res = await salesApi.returnDetail(returnId);
      if (detail?.id === returnId) setDetail(res.return);
      if (res.return.returnType === "coupon" && res.return.couponCode) setCouponResult(res.return);
    } catch (err) {
      swalError("Error", err instanceof Error ? err.message : undefined);
    } finally {
      setActionBusy(null);
    }
  };

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-3">
      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-2">
        <InputGroupField
          type="search"
          placeholder="Buscar por folio o cliente…"
          leftIcon={<Search className="size-4" />}
          className="w-full max-w-56"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => load()}
          disabled={loading}
          className="h-8"
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
        </Button>
        <FormCombobox
          label="Estatus"
          options={[
            { value: "pending", label: "Pendiente" },
            { value: "approved", label: "Aprobada" },
            { value: "completed", label: "Completada" },
            { value: "rejected", label: "Rechazada" },
          ]}
          value={filters.status || null}
          onChange={(v) => setFilters((f) => ({ ...f, status: v ?? "" }))}
          clearable
          placeholder="Todos"
          className="w-40"
        />
        <FormCombobox
          label="Tipo"
          options={[
            { value: "refund", label: "Reembolso" },
            { value: "coupon", label: "Cupón" },
            { value: "points", label: "Puntos" },
            { value: "credit", label: "Crédito" },
            { value: "exchange", label: "Cambio" },
          ]}
          value={filters.returnType || null}
          onChange={(v) => setFilters((f) => ({ ...f, returnType: v ?? "" }))}
          clearable
          placeholder="Todos"
          className="w-40"
        />
        <FormCombobox
          label="Sucursal"
          options={locations}
          value={filters.locationId || null}
          onChange={(v) => setFilters((f) => ({ ...f, locationId: v ?? "" }))}
          clearable
          placeholder="Todas"
          searchable
          className="w-44"
        />
        <DatePicker
          label="Desde"
          value={filters.from ? new Date(filters.from + "T00:00:00") : null}
          onChange={(d) => setFilters((f) => ({ ...f, from: d ? d.toISOString().slice(0, 10) : undefined }))}
        />
        <DatePicker
          label="Hasta"
          value={filters.to ? new Date(filters.to + "T00:00:00") : null}
          onChange={(d) => setFilters((f) => ({ ...f, to: d ? d.toISOString().slice(0, 10) : undefined }))}
        />
        <ClearFiltersButton
          active={Boolean(q || filters.status || filters.returnType || filters.locationId || filters.from || filters.to)}
          onClear={() => {
            setQ("");
            setFilters({ status: "", returnType: "", locationId: "", from: "", to: "" });
          }}
        />
      </div>

      {/* Listado */}
      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-10 text-muted-foreground">
            <Undo2 className="mb-2 size-8" />
            <p>No hay devoluciones registradas</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-2">
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-muted/50"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
                  <Undo2 className="size-4 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">
                      DEV-{row.returnNumber}
                    </span>
                    <ReturnStatusPill status={row.status} />
                    <ReturnTypePill type={row.returnType} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Venta #{row.sale?.locationSaleNumber ?? row.sale?.saleNumber ?? "—"}
                    {row.sale?.customer?.fullName ? ` · ${row.sale.customer.fullName}` : ""}
                    {" · "}
                    {new Date(row.createdAt).toLocaleDateString("es-MX", { dateStyle: "short" })}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums">
                  {money(Number(row.total))}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => openDetail(row)}
                  >
                    <Eye className="size-4" />
                  </Button>
                  {canManage && row.status === "pending" && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-success-ink"
                        disabled={actionBusy === row.id}
                        onClick={() => handleApprove(row.id)}
                      >
                        {actionBusy === row.id ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle className="size-4" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        disabled={actionBusy === row.id}
                        onClick={() => handleReject(row.id)}
                      >
                        <XCircle className="size-4" />
                      </Button>
                    </>
                  )}
                  {canManage && row.status === "approved" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-primary"
                      disabled={actionBusy === row.id}
                      onClick={() => handleComplete(row.id)}
                    >
                      {actionBusy === row.id ? <Loader2 className="size-4 animate-spin" /> : <Tag className="size-4" />}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Paginación */}
          {pageCount > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{total} devoluciones</span>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  ←
                </Button>
                <span>{page} / {pageCount}</span>
                <Button variant="ghost" size="icon" className="h-7 w-7" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}>
                  →
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Dialog detalle */}
      <DialogComponent open={detailOpen} onOpenChange={setDetailOpen} size="lg" title="Detalle de la devolución" description="Artículos devueltos, importe reembolsado y quién lo autorizó.">
        {detailLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : detail ? (
          <ReturnDetailContent
            detail={detail}
            canManage={canManage}
            onApprove={() => handleApprove(detail.id, true)}
            onReject={() => handleReject(detail.id)}
            onComplete={() => handleComplete(detail.id)}
            busy={actionBusy === detail.id}
          />
        ) : null}
      </DialogComponent>
      <DialogComponent
        open={Boolean(couponResult)}
        onOpenChange={(o) => !o && setCouponResult(null)}
        icon={<Ticket className="size-5" />}
        title="Cupón generado"
        description={couponResult ? `Devolución DEV-${couponResult.returnNumber}` : undefined}
        size="sm"
        bodyClassName="space-y-4 text-center"
        footer={
          <>
            <Button variant="outline" onClick={() => setCouponResult(null)}>Cerrar</Button>
            {couponResult && <WhatsAppTicketButton kind="return" id={couponResult.id} />}
            <Button onClick={() => couponResult && window.open(salesApi.returnTicketUrl(couponResult.id), "_blank")}>
              <Printer className="size-4" /> Imprimir ticket
            </Button>
          </>
        }
      >
        {couponResult && (
          <>
            <p className="text-sm text-muted-foreground">Entrega este código al cliente; podrá canjearlo en su próxima compra.</p>
            <button
              type="button"
              className="mx-auto flex items-center gap-2 rounded-xl border-2 border-dashed border-primary bg-primary/5 px-5 py-3 font-mono text-2xl font-bold tracking-widest"
              onClick={() => {
                void navigator.clipboard?.writeText(couponResult.couponCode ?? "");
                toast.success("Código copiado");
              }}
              aria-label="Copiar código del cupón"
            >
              {couponResult.couponCode} <Copy className="size-4 text-muted-foreground" />
            </button>
            <p className="text-lg font-bold tabular-nums">{money(Number(couponResult.couponAmount ?? 0))}</p>
            {couponResult.couponExpiresAt && (
              <p className="text-xs text-muted-foreground">Vence el {new Date(couponResult.couponExpiresAt).toLocaleDateString("es-MX", { dateStyle: "long" })}</p>
            )}
          </>
        )}
      </DialogComponent>
      <RefundCompletionDialog
        open={refundOpen}
        onOpenChange={setRefundOpen}
        detail={refundDetail}
        onCompleted={() => {
          toast.success(refundDetail?.returnType === "exchange" ? "Diferencia entregada y devolución procesada" : "Reembolso registrado y devolución procesada");
          void load();
          if (detail?.id === refundDetail?.id && refundDetail) {
            void salesApi.returnDetail(refundDetail.id).then((response) => setDetail(response.return));
          }
        }}
      />
    </div>
  );
}

function ReturnDetailContent({
  detail,
  canManage,
  onApprove,
  onReject,
  onComplete,
  busy,
}: {
  detail: SaleReturnDetail;
  canManage: boolean;
  onApprove: () => void;
  onReject: () => void;
  onComplete: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold">
            DEV-{detail.returnNumber}
          </h3>
          <p className="text-sm text-muted-foreground">
            Venta #{detail.sale?.locationSaleNumber ?? detail.sale?.saleNumber}
            {" · "}
            {new Date(detail.createdAt).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
        <div className="flex gap-2">
          <ReturnStatusPill status={detail.status} />
          <ReturnTypePill type={detail.returnType} />
        </div>
      </div>

      {/* Info de la venta original */}
      {detail.sale && (
        <div className="rounded-lg bg-muted/50 p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Cliente</span>
            <span>{detail.sale.customerName ?? "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Total venta</span>
            <span className="font-medium tabular-nums">{money(Number(detail.sale.total))}</span>
          </div>
        </div>
      )}

      {/* Items devueltos */}
      <div className="space-y-2">
        <p className="text-sm font-medium">Productos devueltos</p>
        {detail.items.map((item) => (
          <div key={item.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
            <div>
              <p className="font-medium">{item.productName}</p>
              {item.variantName && item.variantName !== "Default" && <p className="text-xs text-muted-foreground">{item.variantName}</p>}
              {item.reason && <p className="text-xs text-muted-foreground italic">Motivo: {item.reason}</p>}
              <p className="text-xs text-muted-foreground">
                Cant: {qty(item.quantity)} × {money(Number(item.unitPrice))}
                {item.restockable ? " · Re-estacionable" : ""}
              </p>
            </div>
            <span className="font-bold tabular-nums">{money(Number(item.lineTotal))}</span>
          </div>
        ))}
      </div>

      {/* Resumen */}
      <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="tabular-nums">{money(Number(detail.subtotal))}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">IVA</span>
          <span className="tabular-nums">{money(Number(detail.tax))}</span>
        </div>
        <div className="flex justify-between border-t pt-1 font-bold">
          <span>Total devolución</span>
          <span className="tabular-nums">{money(Number(detail.total))}</span>
        </div>
      </div>

      {/* Info de resolución */}
      {detail.status === "completed" && (
        <div className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm">
          <p className="font-medium text-success-ink">Devolución procesada</p>
          {(detail.returnType === "refund" || detail.returnType === "exchange") && detail.refundPayments.length > 0 && (
            <div className="mt-2 space-y-1 text-success-ink">
              {detail.refundPayments.map((payment) => (
                <p key={payment.id} className="flex flex-wrap justify-between gap-2">
                  <span>{REFUND_METHOD_LABELS[payment.method] ?? payment.method}</span>
                  <span className="font-medium tabular-nums">
                    {money(Number(payment.amount))}{payment.reference ? ` · Ref. ${payment.reference}` : ""}
                  </span>
                </p>
              ))}
            </div>
          )}
          {detail.returnType === "coupon" && detail.couponCode && (
            <p className="mt-1 text-success-ink">Cupón: <code className="font-bold">{detail.couponCode}</code> por {money(Number(detail.couponAmount ?? 0))}{detail.couponExpiresAt ? ` · Vence: ${new Date(detail.couponExpiresAt).toLocaleDateString("es-MX")}` : ""}</p>
          )}
          {detail.pointsAwarded && Number(detail.pointsAwarded) > 0 && (
            <p className="mt-1 text-success-ink">Se bonificaron <span className="font-bold">{qty(detail.pointsAwarded)}</span> puntos{detail.settlement?.customer ? ` a ${detail.settlement.customer.name}` : " al cliente"}.</p>
          )}
          {detail.creditApplied && Number(detail.creditApplied) > 0 && (
            <p className="mt-1 text-success-ink">Se abonaron <span className="font-bold">{money(Number(detail.creditApplied))}</span> a la deuda de crédito{detail.settlement?.customer ? ` de ${detail.settlement.customer.name}` : ""}.</p>
          )}
          {detail.returnType === "exchange" && (
            <p className="mt-1 text-success-ink">Producto devuelto al stock. Crea una nueva venta con el producto de reemplazo.</p>
          )}
        </div>
      )}

      {detail.status === "rejected" && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p className="font-medium text-destructive">Rechazada</p>
        </div>
      )}

      {/* Motivo */}
      {detail.reason && (
        <div className="text-sm">
          <span className="text-muted-foreground">Motivo: </span>
          {detail.reason}
        </div>
      )}
      {detail.notes && (
        <div className="text-sm">
          <span className="text-muted-foreground">Notas: </span>
          {detail.notes}
        </div>
      )}

      {/* Acciones */}
      <div className="flex gap-2 border-t pt-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => window.open(salesApi.returnTicketUrl(detail.id), "_blank")}
        >
          <Ticket className="size-4" /> Ticket PDF
        </Button>
        <WhatsAppTicketButton kind="return" id={detail.id} size="sm" />
        <div className="flex-1" />
        {canManage && detail.status === "pending" && (
          <>
            <Button variant="destructive" size="sm" disabled={busy} onClick={onReject}>
              <XCircle className="size-4" /> Rechazar
            </Button>
            <div className="w-full sm:w-72">
              <SlideToPay action="approval" label="Desliza para aprobar" disabled={busy} onConfirm={onApprove} />
            </div>
          </>
        )}
        {canManage && detail.status === "approved" && (
          <Button size="sm" disabled={busy} onClick={onComplete}>
            <Tag className="size-4" /> Procesar devolución
          </Button>
        )}
      </div>
    </div>
  );
}
