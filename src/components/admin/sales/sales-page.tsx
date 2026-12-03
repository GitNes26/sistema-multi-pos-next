"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  FileDown,
  FileSpreadsheet,
  Loader2,
  Printer,
  ReceiptText,
  Search,
  Undo2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { DialogComponent } from "@/components/ui/dialog"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { PageHeader } from "@/components/layout/page-header"
import { InputGroupField } from "@/components/base/input-group-field"
import { DatePicker } from "@/components/base/date-picker"
import { FormCombobox } from "@/components/base/form-combobox"
import { DataTable, PageSizeSelect } from "@/components/base/data-table"
import { crudApi, salesApi, saleFolio, type SaleRow, type SaleDetail } from "@/lib/api"
import { swalError, swalToast } from "@/lib/swal"
import { cleanItemName } from "@/lib/pos/item-name"
import { money, qty } from "@/lib/pos/money"
import { PAYMENT_METHOD_LABELS } from "@/lib/pos/config"
import { ReturnDialog } from "./return-dialog"
import { ReturnsTab } from "./returns-tab"
import { parseTicketCode } from "@/lib/sales/ticket-code"
import { WhatsAppTicketButton } from "@/components/shared/whatsapp-ticket-button"

// FASE 9 — Historial de ventas del POS.

interface SalesPageProps {
  canView: boolean
  canManage?: boolean
  icon?: React.ReactNode
}

interface FilterOption {
  id: string
  name: string
}

interface SaleFilters {
  q: string
  locationId: string
  employeeId: string
  cashRegisterId: string
  from: string
  to: string
}

// Valor de "todas" en los selectores; en los filtros se guarda como "" (sin filtro).
const ALL = "__all"
const SHORT_DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
const localIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

const EMPTY_FILTERS: SaleFilters = {
  q: "",
  locationId: "",
  employeeId: "",
  cashRegisterId: "",
  from: "",
  to: "",
}

export function SalesPage({
  canView,
  canManage = false,
  icon,
}: SalesPageProps) {
  const [rows, setRows] = useState<SaleRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(false)
  // ?q=… (enlaces desde el POS y los pedidos) llega ya escrito en el buscador.
  const initialQ = useSearchParams().get("q") ?? ""
  const [q, setQ] = useState(initialQ)
  const [debouncedQ, setDebouncedQ] = useState(initialQ)
  const [options, setOptions] = useState<{
    locations: FilterOption[]
    employees: FilterOption[]
    registers: FilterOption[]
  }>({ locations: [], employees: [], registers: [] })
  const [filters, setFilters] = useState<SaleFilters>(EMPTY_FILTERS)
  const [detail, setDetail] = useState<SaleDetail | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [busy, setBusy] = useState<"xlsx" | "pdf" | null>(null)
  const [tab, setTab] = useState("ventas")

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 350)
    return () => clearTimeout(t)
  }, [q])

  // Deep link desde notificaciones: ?q=<folio> precarga la búsqueda.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initial = params.get("q")
    if (initial) setQ(initial)
  }, [])

  useEffect(() => {
    setPage(1)
  }, [debouncedQ, filters])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await salesApi.list({
        page,
        pageSize,
        q: debouncedQ,
        locationId: filters.locationId || undefined,
        employeeId: filters.employeeId || undefined,
        cashRegisterId: filters.cashRegisterId || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      })
      setRows(res.rows)
      setTotal(res.total)
      if (parseTicketCode(debouncedQ) && res.rows.length === 1) {
        const result = await salesApi.detail(res.rows[0].id)
        setDetail(result.sale)
        setDetailOpen(true)
      }
    } catch (err) {
      swalError(
        "No se pudo cargar las ventas",
        err instanceof Error ? err.message : undefined
      )
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, debouncedQ, filters])

  useEffect(() => {
    if (canView) load()
  }, [canView, load])

  const loadOptions = useCallback(async () => {
    try {
      const [locations, employees, registers] = await Promise.all([
        crudApi
          .list("locations", { pageSize: 250 })
          .then((r) =>
            r.rows.filter((x) => x.isActive !== false && x.active !== false).map((x) => ({ id: String(x.id), name: String(x.name) }))
          ),
        crudApi.list("employees", { pageSize: 250 }).then((r) =>
          r.rows.filter((x) => x.isActive !== false && x.active !== false).map((x) => ({
            id: String(x.id),
            name: String(x.fullName ?? ""),
          }))
        ),
        crudApi
          .list("cashRegisters", { pageSize: 250 })
          .then((r) =>
            r.rows.filter((x) => x.isActive !== false && x.active !== false).map((x) => ({ id: String(x.id), name: String(x.name) }))
          ),
      ])
      setOptions({ locations, employees, registers })
    } catch {
      // fallo silencioso si no hay datos
    }
  }, [])

  useEffect(() => {
    if (canView) loadOptions()
  }, [canView, loadOptions])

  const openDetail = async (row: SaleRow) => {
    try {
      const res = await salesApi.detail(row.id)
      setDetail(res.sale)
      setDetailOpen(true)
    } catch (err) {
      swalError(
        "No se pudo cargar el detalle",
        err instanceof Error ? err.message : undefined
      )
    }
  }

  const tableColumns = useMemo(
    () => [
      {
        id: "folio",
        header: "Folio",
        cell: ({ row }: { row: { original: SaleRow } }) => (
          <span className="flex flex-col">
            <span className="font-medium tabular-nums">{saleFolio(row.original)}</span>
            {row.original.orderNumber != null && (
              <span className="text-xs text-muted-foreground tabular-nums">Pedido · #{row.original.locationSaleNumber ?? row.original.saleNumber}</span>
            )}
            {row.original.returnInfo && <ReturnBadge info={row.original.returnInfo} />}
          </span>
        ),
      },
      {
        id: "fecha",
        header: "Fecha",
        cell: ({ row }: { row: { original: SaleRow } }) =>
          new Date(row.original.createdAt).toLocaleString("es-MX", SHORT_DATE),
      },
      {
        id: "sucursal",
        header: "Sucursal",
        cell: ({ row }: { row: { original: SaleRow } }) =>
          row.original.locationName,
      },
      {
        id: "cajero",
        header: "Cajero",
        cell: ({ row }: { row: { original: SaleRow } }) =>
          row.original.employeeName ?? row.original.cashierName ?? "—",
      },
      {
        id: "cliente",
        header: "Cliente",
        cell: ({ row }: { row: { original: SaleRow } }) =>
          row.original.customerName ?? "—",
      },
      {
        id: "items",
        header: "Art.",
        cell: ({ row }: { row: { original: SaleRow } }) =>
          row.original.itemCount,
      },
      {
        id: "total",
        header: "Total",
        cell: ({ row }: { row: { original: SaleRow } }) => (
          <span className="font-bold tabular-nums">
            {money(row.original.total)}
          </span>
        ),
      },
    ],
    []
  )

  const exportFn = async (format: "xlsx" | "pdf") => {
    setBusy(format)
    try {
      const params = {
        q: debouncedQ,
        locationId: filters.locationId || undefined,
        employeeId: filters.employeeId || undefined,
        cashRegisterId: filters.cashRegisterId || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      }
      if (format === "xlsx") await salesApi.exportXlsx(params)
      else await salesApi.exportPdf(params)
      swalToast("Exportación generada")
    } catch (err) {
      swalError(
        "No se pudo exportar",
        err instanceof Error ? err.message : undefined
      )
    } finally {
      setBusy(null)
    }
  }

  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  if (!canView) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          No tienes permiso para ver el historial de ventas.
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <PageHeader
        icon={icon}
        title="Ventas"
        description="Historial de ventas y devoluciones del punto de venta."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="ventas">Ventas</TabsTrigger>
          <TabsTrigger value="devoluciones">Devoluciones</TabsTrigger>
        </TabsList>

        <TabsContent value="ventas" className="space-y-0">
          <Card>
            <CardContent className="space-y-3 pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <FormCombobox
                  value={filters.locationId || ALL}
                  onChange={(v) => setFilters((f) => ({ ...f, locationId: v === ALL ? "" : v }))}
                  options={[
                    { value: ALL, label: "Todas las sucursales" },
                    ...options.locations.map((l) => ({
                      value: l.id,
                      label: l.name,
                    })),
                  ]}
                  clearable={false}
                  searchable={options.locations.length > 5}
                  className="w-52"
                />
                <FormCombobox
                  value={filters.employeeId || ALL}
                  onChange={(v) => setFilters((f) => ({ ...f, employeeId: v === ALL ? "" : v }))}
                  options={[
                    { value: ALL, label: "Todos los empleados" },
                    ...options.employees.map((e) => ({
                      value: e.id,
                      label: e.name,
                    })),
                  ]}
                  clearable={false}
                  searchable={options.employees.length > 5}
                  className="w-52"
                />
                <FormCombobox
                  value={filters.cashRegisterId || ALL}
                  onChange={(v) =>
                    setFilters((f) => ({ ...f, cashRegisterId: v === ALL ? "" : v }))
                  }
                  options={[
                    { value: ALL, label: "Todas las cajas" },
                    ...options.registers.map((r) => ({
                      value: r.id,
                      label: r.name,
                    })),
                  ]}
                  clearable={false}
                  searchable={options.registers.length > 5}
                  className="w-52"
                />
                <DatePicker
                  value={
                    filters.from ? new Date(filters.from + "T00:00:00") : null
                  }
                  onChange={(d) =>
                    setFilters((f) => ({
                      ...f,
                      from: d ? localIso(d) : "",
                    }))
                  }
                  placeholder="Desde"
                  clearable
                  className="w-40"
                />
                <DatePicker
                  value={filters.to ? new Date(filters.to + "T00:00:00") : null}
                  onChange={(d) =>
                    setFilters((f) => ({
                      ...f,
                      to: d ? localIso(d) : "",
                    }))
                  }
                  placeholder="Hasta"
                  clearable
                  className="w-40"
                />

                {(filters.locationId ||
                  filters.employeeId ||
                  filters.cashRegisterId ||
                  filters.from ||
                  filters.to) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8"
                    onClick={() => setFilters(EMPTY_FILTERS)}
                  >
                    Limpiar
                  </Button>
                )}

                <div className="ml-auto flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => exportFn("xlsx")}
                    disabled={busy !== null}
                  >
                    {busy === "xlsx" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="size-4" />
                    )}
                    Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => exportFn("pdf")}
                    disabled={busy !== null}
                  >
                    {busy === "pdf" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <FileDown className="size-4" />
                    )}
                    PDF
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {total} venta(s)
                  </span>
                </div>
              </div>

              <DataTable
                columns={tableColumns}
                data={rows}
                searchable={false}
                showColumnVisibility={false}
                showPagination={false}
                loading={loading}
                emptyMessage="Sin ventas"
                rowKey={(r) => r.id}
                onRowClick={openDetail}
                renderCard={(r) => (
                  <SaleCard row={r} onOpen={() => openDetail(r)} />
                )}
                onRefresh={() => load()}
                refreshing={loading}
                toolbarSlot={
                  <InputGroupField
                    placeholder="Cliente, cajero, folio…"
                    leftIcon={<Search className="size-4" />}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    className="w-full sm:w-72"
                  />
                }
              />

              {!loading && total > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <div className="flex items-center gap-3">
                    <PageSizeSelect value={pageSize} onChange={(n) => { setPageSize(n); setPage(1) }} />
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {from}–{to} de {total}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      ←
                    </Button>
                    <span className="px-2 text-sm tabular-nums text-muted-foreground">
                      {page} / {pageCount}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={page >= pageCount}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      →
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="devoluciones" className="space-y-0">
          <Card>
            <CardContent className="pt-5">
              <ReturnsTab canView={canView} canManage={canManage} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {detail && (
        <SaleDetailDialog
          sale={detail}
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          onReturnCreated={() => {
            setDetailOpen(false)
            setTab("devoluciones")
          }}
        />
      )}
    </>
  )
}

function SaleCard({ row, onOpen }: { row: SaleRow; onOpen: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2" onClick={onOpen}>
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{saleFolio(row)}</span>
          {row.orderNumber != null && <Badge variant="outline">Pedido</Badge>}
          {row.returnInfo && <ReturnBadge info={row.returnInfo} />}
          <Badge variant="secondary">{row.locationName}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {new Date(row.createdAt).toLocaleString("es-MX", SHORT_DATE)} ·{" "}
          {row.customerName ?? "Cliente general"}
        </p>
      </div>
      <span className="font-bold tabular-nums">{money(row.total)}</span>
    </div>
  )
}

function SaleDetailDialog({
  sale,
  open,
  onClose,
  onReturnCreated,
}: {
  sale: SaleDetail
  open: boolean
  onClose: () => void
  onReturnCreated?: () => void
}) {
  const [showReturn, setShowReturn] = useState(false)

  // El ticket reimpreso es el PDF oficial con la marca «REIMPRESIÓN».
  const print = () => window.open(`/api/pos/ticket/${sale.id}?reprint=1`, "_blank")

  return (
    <DialogComponent
      open={open}
      onOpenChange={(o) => !o && onClose()}
      className="sm:max-w-md"
      icon={<ReceiptText className="size-5" />}
      title={sale.orderNumber != null ? `Venta por pedido ${saleFolio(sale)}` : `Venta ${saleFolio(sale)}`}
      description={`${sale.locationName} · ${new Date(sale.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}`}
      footer={
        <div className="flex gap-2">
          {!sale.returnInfo && sale.status === "completed" && (
            <Button
              variant="outline"
              onClick={() => setShowReturn(true)}
              className="flex-1"
            >
              <Undo2 className="size-4" /> Devolución
            </Button>
          )}
          <WhatsAppTicketButton kind="sale" id={sale.id} className="flex-1" />
          <Button onClick={print} className="flex-1">
            <Printer className="size-4" /> Imprimir
          </Button>
        </div>
      }
    >
      {sale.returnInfo && (
        <div className="flex items-center justify-between rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          <ReturnBadge info={sale.returnInfo} />
          <span className="text-xs text-muted-foreground">Esta venta ya no admite otra devolución</span>
        </div>
      )}
      {(
        <>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Cajero</span>
              <span>{sale.employeeName ?? sale.cashierName ?? "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Caja</span>
              <span>{sale.registerName ?? "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Cliente</span>
              <span>{sale.customerName ?? "—"}</span>
            </div>
            {sale.customerCode && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Nº cliente</span>
                <span>{sale.customerCode}</span>
              </div>
            )}
          </div>

          <div className="border-t pt-3">
            <div className="space-y-2">
              {sale.items.map((i) => (
                <div key={i.id} className="flex flex-col text-sm">
                  <div className="flex justify-between">
                    <span className="font-medium">{cleanItemName(i.productName, i.productType)}</span>
                    <span className="font-semibold tabular-nums">
                      {money(i.lineTotal ?? i.totalPrice ?? 0)}
                    </span>
                  </div>
                  {i.bulkQuantityDisplay ? (
                    <p className="text-xs text-muted-foreground">
                      {i.bulkQuantityDisplay}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {qty(i.quantity)} × {money(i.unitPrice)}
                      {i.variantName ? ` · ${i.variantName}` : ""}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="tabular-nums">{money(sale.subtotal)}</span>
            </div>
            {sale.discounts.map((d, idx) => (
              <div key={idx} className="flex justify-between gap-3">
                <span className="min-w-0 break-words text-muted-foreground">{d.label}</span>
                <span className="shrink-0 whitespace-nowrap tabular-nums text-success-ink">
                  -{money(d.amount)}
                </span>
              </div>
            ))}
            {sale.discount > 0 && sale.discounts.length === 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Descuento</span>
                <span className="tabular-nums text-success-ink">
                  -{money(sale.discount)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Impuestos</span>
              <span className="tabular-nums">{money(sale.tax)}</span>
            </div>
            {sale.pointsRedeemedValue > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Puntos canjeados</span>
                <span className="tabular-nums text-success-ink">
                  -{money(sale.pointsRedeemedValue)}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t pt-1 text-base font-bold">
              <span>TOTAL</span>
              <span className="tabular-nums">{money(sale.total)}</span>
            </div>
            {sale.changeGiven > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Cambio</span>
                <span className="tabular-nums">{money(sale.changeGiven)}</span>
              </div>
            )}
          </div>

          <div className="space-y-1 border-t pt-3 text-sm">
            {sale.payments.map((p, idx) => (
              <div key={idx} className="flex justify-between">
                <span className="text-muted-foreground">
                  {p.method in PAYMENT_METHOD_LABELS
                    ? PAYMENT_METHOD_LABELS[
                        p.method as keyof typeof PAYMENT_METHOD_LABELS
                      ]
                    : p.method}
                  {p.reference ? ` (${p.reference})` : ""}
                </span>
                <span className="tabular-nums">{money(p.amount)}</span>
              </div>
            ))}
          </div>

          {sale.pointsEarned > 0 && (
            <p className="border-t pt-2 text-sm text-muted-foreground">
              Puntos por esta compra:{" "}
              <span className="font-bold text-foreground">
                {Math.floor(sale.pointsEarned)}
              </span>
            </p>
          )}
        </>
      )}
      <ReturnDialog
        open={showReturn}
        onOpenChange={setShowReturn}
        sale={sale}
        onCreated={onReturnCreated}
      />
    </DialogComponent>
  )
}

const RETURN_TYPE_SHORT: Record<string, string> = { refund: "Reembolso", coupon: "Cupón", points: "Puntos", credit: "Crédito", exchange: "Cambio" }

function ReturnBadge({ info }: { info: { returnNumber: number; returnType: string; status: string } }) {
  return (
    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning-ink">
      <Undo2 className="size-3" />
      Devuelta · DEV-{info.returnNumber}
      <span className="font-normal">({RETURN_TYPE_SHORT[info.returnType] ?? info.returnType})</span>
    </span>
  )
}
