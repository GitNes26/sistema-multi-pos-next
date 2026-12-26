"use client";

import { posProductBlocked } from "@/lib/pos/availability";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LockKeyhole, Printer } from "lucide-react";
import { DialogComponent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePosStore, selectCustomer } from "@/stores/pos-store";
import type { PosCatalog, PosCombo, PosLineItem, PosProduct, PosSalePayload } from "@/types/pos";
import { swalToast, swalError } from "@/lib/swal";
import { bulkDisplay } from "@/stores/pos-store";
import { usePosRefresh } from "@/hooks/use-pos-refresh";
import { useCatalogLive } from "@/hooks/use-catalog-live";
import { PosRoleGuide } from "./pos-role-guide";
import { StationBar } from "@/components/station/station";
import { parseSaleSourceParam } from "@/lib/pos/sale-source";
import { SupervisorProvider } from "./supervisor-gate";
import { PosHeader } from "./pos-header";
import { CatalogPanel } from "./catalog-panel";
import { TicketPanel } from "./ticket-panel";
import { BulkModal, type BulkDraft } from "./bulk-modal";
import { VariantDialog } from "./variant-dialog";
import { CustomerModal } from "./customer-modal";
import { DiscountDialog } from "./discount-dialog";
import { PaymentDialog } from "./payment-dialog";
import { ProductBuilder } from "./product-builder";
import { lineBuilderInitial, lineEditMode } from "@/lib/pos/line-edit";
import { CashRegisterPanel } from "./cash-register-panel";
import { CatalogsModal } from "./catalogs-modal";
import { Receipt } from "./receipt";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { usePersistedSplit } from "@/hooks/use-persisted-split";
import { WhatsAppTicketButton } from "@/components/shared/whatsapp-ticket-button";

interface PosAppProps {
  catalog: PosCatalog;
  /** true si la sesión puede abrir/cerrar caja (cash.open/cash.close). */
  canOperateCash?: boolean;
  /** true si la sesión ve la agenda de citas (appointments.view). */
  canViewAgenda?: boolean;
  /** true si la sesión ve reservaciones (reservations.view). */
  canViewReservations?: boolean;
  /** Modo de negocio de la org activa (para la guía de roles mesa/KDS). */
  orgMode?: string | null;
}

type BulkTarget = {
  product: PosProduct;
  editing?: { key: string; draft: BulkDraft };
};

interface PosSplitProps {
  catalogCollapsed: boolean;
  onToggleCollapsed: () => void;
  onSelect: (product: PosProduct) => void;
  onSelectCombo: (combo: PosCombo) => void;
  onEditLine: (item: PosLineItem) => void;
  onOpenCustomer: () => void;
  onOpenDiscount: () => void;
  onCheckout: () => void;
  onSplitBill: (parts: number) => void;
}

/**
 * Divide la pantalla del POS según la orientación (`stacked` = ticket arriba /
 * catálogo abajo para tablet vertical; `wide` = catálogo | ticket para desktop
 * y tablet apaisada). El reparto que deja el usuario al arrastrar el separador
 * se recuerda por sucursal y por eje (localStorage), así sobrevive al recargar
 * y al girar la tablet. Se monta con `key` desde PosApp para reiniciar limpio
 * cuando cambia la orientación.
 */
function PosSplit({
  variant,
  locationId,
  ...handlers
}: PosSplitProps & { variant: "stacked" | "wide"; locationId: string }) {
  const axis = variant === "stacked" ? "v" : "h";
  // Mismo patrón compartido con pedidos/mesas/reportes: reparto por sucursal
  // y eje. La clave `fb.pos-split.{eje}:{locationId}` se conserva para no
  // perder las preferencias guardadas antes de la extracción.
  const { groupRef, onLayoutChanged } = usePersistedSplit("pos-split", axis, locationId);

  if (variant === "stacked") {
    return (
      /* Modo vertical (tablet en vertical / estrecho): ticket arriba y
         catálogo abajo, ambos paneles arrastrables con safe area. El ticket
         arranca más alto que su contenido fijo (totales + cobrar) para que
         nada se corte; si el espacio es muy justo, un scroll de respaldo evita
         que se desborde sobre el separador. */
      <ResizablePanelGroup
        groupRef={groupRef}
        orientation="vertical"
        onLayoutChanged={onLayoutChanged}
        className="size-full"
      >
        <ResizablePanel id="ticket" defaultSize="40" minSize="30" maxSize="68" className="min-h-0">
          <div className="scrollbar-none h-full min-h-0 overflow-y-auto overscroll-contain">
            <TicketPanel
              onEditLine={handlers.onEditLine}
              onOpenCustomer={handlers.onOpenCustomer}
              onOpenDiscount={handlers.onOpenDiscount}
              onCheckout={handlers.onCheckout}
              onSplitBill={handlers.onSplitBill}
            />
          </div>
        </ResizablePanel>
        <ResizableHandle
          withHandle
          className="h-2 w-full shrink-0 items-center justify-center bg-border/70"
        />
        <ResizablePanel id="catalog" defaultSize="60" minSize="32" className="min-h-0 pb-[env(safe-area-inset-bottom)]">
          <CatalogPanel
            onSelect={handlers.onSelect}
            onSelectCombo={handlers.onSelectCombo}
            collapsed={handlers.catalogCollapsed}
            onToggleCollapsed={handlers.onToggleCollapsed}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    );
  }

  return (
    /* Modo ancho (desktop / tablet apaisada): catálogo | ticket. */
    <ResizablePanelGroup
      groupRef={groupRef}
      orientation="horizontal"
      onLayoutChanged={onLayoutChanged}
      className="gap-0"
    >
      <ResizablePanel id="catalog" defaultSize="65" minSize="35" className="min-w-0 pb-[env(safe-area-inset-bottom)]">
        <CatalogPanel
          onSelect={handlers.onSelect}
          onSelectCombo={handlers.onSelectCombo}
          collapsed={handlers.catalogCollapsed}
          onToggleCollapsed={handlers.onToggleCollapsed}
        />
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel id="ticket" defaultSize="35" minSize="25" className="min-w-0">
        <section className="scrollbar-none h-full overflow-y-auto">
          <TicketPanel
            onEditLine={handlers.onEditLine}
            onOpenCustomer={handlers.onOpenCustomer}
            onOpenDiscount={handlers.onOpenDiscount}
            onCheckout={handlers.onCheckout}
            onSplitBill={handlers.onSplitBill}
          />
        </section>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

export function PosApp({
  catalog,
  canOperateCash = false,
  canViewAgenda = false,
  canViewReservations = false,
  orgMode = null,
}: PosAppProps) {
  const setCatalog = usePosStore((s) => s.setCatalog);
  const products = usePosStore((s) => s.products);
  const addProduct = usePosStore((s) => s.addProduct);
  const addBulk = usePosStore((s) => s.addBulk);
  const addConfiguredItem = usePosStore((s) => s.addConfiguredItem);
  const editItem = usePosStore((s) => s.editItem);
  const clearTicket = usePosStore((s) => s.clearTicket);
  const refresh = usePosRefresh();
  // Un servicio activado/desactivado desde otra caja (o la propia) se refleja al instante.
  useCatalogLive(() => void refresh());
  const router = useRouter();

  // Layout sensible a la pantalla: en pantallas anchas el POS es de dos
  // columnas (catálogo | ticket). En vertical/estrecho (tablet en vertical,
  // móvil) se apilan: ticket arriba y catálogo abajo, ambos con arrastre.
  const isWide = useMediaQuery("(min-width: 1024px)");
  const isShort = useMediaQuery("(max-height: 559px)");
  const stacked = !isWide && !isShort;

  const [catalogCollapsed, setCatalogCollapsed] = useState(false);
  const [bulkTarget, setBulkTarget] = useState<BulkTarget | null>(null);
  const [variantTarget, setVariantTarget] = useState<PosProduct | null>(null);
  // Renglón del ticket que se está editando (constructor o cambio de tamaño).
  const [editingLine, setEditingLine] = useState<PosLineItem | null>(null);
  const [customerOpen, setCustomerOpen] = useState(false);
  // Con lealtad activa, antes de cobrar se pregunta por el cliente (una vez por ticket si lo omiten).
  const loyaltyOn = usePosStore((s) => s.loyalty.enabled);
  const ticketEmpty = usePosStore((s) => s.items.length === 0);
  const [customerPrompt, setCustomerPrompt] = useState(false);
  const [customerSkipped, setCustomerSkipped] = useState(false);
  const pendingCheckout = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (ticketEmpty) setCustomerSkipped(false);
  }, [ticketEmpty]);
  // Sin caja abierta no se puede cobrar: se avisa de entrada (no al final) y se retoma el cobro al abrirla.
  const cashSession = usePosStore((s) => s.session);
  const [cashPrompt, setCashPrompt] = useState(false);
  const pendingAfterCash = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!cashSession || !pendingAfterCash.current) return;
    const resume = pendingAfterCash.current;
    pendingAfterCash.current = null;
    setCashPrompt(false);
    resume();
  }, [cashSession]);
  const startCheckout = (go: () => void): void => {
    if (!usePosStore.getState().session) {
      pendingAfterCash.current = () => startCheckout(go);
      setCashPrompt(true);
      return;
    }
    if (loyaltyOn && !usePosStore.getState().customerId && !customerSkipped) {
      pendingCheckout.current = go;
      setCustomerPrompt(true);
      setCustomerOpen(true);
      return;
    }
    go();
  };
  const closeCustomer = () => {
    setCustomerOpen(false);
    if (!customerPrompt) return;
    setCustomerPrompt(false);
    const go = pendingCheckout.current;
    pendingCheckout.current = null;
    // Si lo asoció, sigue al cobro; si cerró con la X, se queda en el ticket.
    if (go && usePosStore.getState().customerId) go();
  };
  const skipCustomer = () => {
    setCustomerSkipped(true);
    setCustomerPrompt(false);
    const go = pendingCheckout.current;
    pendingCheckout.current = null;
    go?.();
  };
  const [discountOpen, setDiscountOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [catalogsOpen, setCatalogsOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [builderTarget, setBuilderTarget] = useState<PosProduct | null>(null);
  // Diálogo de la guía de roles (mesa/KDS): lo abre la tarjeta o el menú del
  // header («Guía del POS»), así se reabre aunque la tarjeta esté descartada.
  const [guideOpen, setGuideOpen] = useState(false);
  const [lastSale, setLastSale] = useState<{
    sale: { id: string; saleNumber: string; locationName: string; legends?: string[] };
    payload: PosSalePayload;
  } | null>(null);
  const [splitParts, setSplitParts] = useState<number | null>(null);
  const [ticketPaper, setTicketPaper] = useState<58 | 80>(80);

  useEffect(() => {
    setCatalog(catalog);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog]);

  // «Cobrar en POS» desde una orden, cita o renta: /pos?cobrar=tipo:id
  const ticketSource = usePosStore((s) => s.source);
  useEffect(() => {
    const source = parseSaleSourceParam(new URLSearchParams(window.location.search).get("cobrar"));
    if (!source) return;
    // Se quita de la dirección para que recargar no vuelva a cargarlo.
    window.history.replaceState(null, "", "/pos");
    void (async () => {
      const data = await fetch(`/api/pos/source?type=${source.type}&id=${encodeURIComponent(source.id)}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null);
      if (!data?.ok) {
        swalError("No se pudo cargar el cobro", data?.error ?? "Revisa tu conexión e inténtalo de nuevo.");
        return;
      }
      if (data.locationId && data.locationId !== usePosStore.getState().location.id) {
        swalError("Es de otra sucursal", "Cóbralo desde su módulo o cambia de sucursal.");
        return;
      }
      usePosStore.getState().loadSource({ ...source, label: data.label, discount: data.discount }, data.lines, data.customer);
    })();
  }, []);

  useEffect(() => {
    setTicketPaper(window.localStorage.getItem("multipos.ticket-paper") === "58" ? 58 : 80);
  }, []);

  const chooseTicketPaper = (paper: 58 | 80) => {
    setTicketPaper(paper);
    window.localStorage.setItem("multipos.ticket-paper", String(paper));
  };

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(sync, 20_000);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh]);

  const selectProduct = (product: PosProduct) => {
    if (posProductBlocked(product)) {
      swalError("Ya no hay", product.availabilityNote || `${product.name} no está disponible por el momento.`);
      return;
    }
    if (product.bulk) {
      setBulkTarget({ product });
      return;
    }
    // Producto personalizado: el constructor es obligatorio y ahí mismo se
    // elige el tamaño (variante), igual que en el portal.
    if (product.hasOptions && product.options.length > 0) {
      setBuilderTarget(product);
      return;
    }
    if (product.variantCount > 1) {
      setVariantTarget(product);
      return;
    }
    addProduct(product);
  };

  /** Abre el constructor con el tamaño elegido (variante) ya aplicado. */
  const openBuilderWithVariant = (product: PosProduct, variantId?: string) => {
    const variant = variantId
      ? product.variants.find((v) => v.id === variantId)
      : null;
    if (!variant) {
      setBuilderTarget(product);
      return;
    }
    setBuilderTarget({
      ...product,
      variantId: variant.id,
      price: variant.price,
      name: `${product.name} · ${variant.name}`,
    });
  };

  /** Toque en un renglón del ticket: reabre lo que lo armó (peso, constructor o tamaño). */
  const openLineEdit = (line: PosLineItem) => {
    const product = products.find((p) => p.productId === line.productId);
    const mode = lineEditMode(line, product);
    if (!product || !mode) return;
    if (mode === "bulk") return openBulkEdit(line);
    setEditingLine(line);
    if (mode === "builder") setBuilderTarget(product);
    else setVariantTarget(product);
  };
  const builderInitial = useMemo(() => (editingLine ? lineBuilderInitial(editingLine) : null), [editingLine]);

  const openBulkEdit = (line: PosLineItem) => {
    const product = products.find((p) => p.productId === line.productId);
    if (!product || !product.bulk) return;
    setBulkTarget({
      product,
      editing: {
        key: line.key,
        draft: {
          qty: line.qty,
          unitId: line.unitId ?? product.bulk.unitId,
          pricePerUnit: line.unitPrice,
          abbrev: line.unitAbbrev,
          unitName: line.unitAbbrev,
        },
      },
    });
  };

  const confirmBulk = (product: PosProduct, draft: BulkDraft, editingKey?: string) => {
    if (editingKey) {
      editItem(editingKey, {
        qty: draft.qty,
        unitPrice: draft.pricePerUnit,
        unitId: draft.unitId,
        unitAbbrev: draft.abbrev,
        bulkQuantityDisplay: bulkDisplay(draft.qty, draft.abbrev, draft.pricePerUnit),
      });
    } else {
      addBulk(product, draft);
    }
    setBulkTarget(null);
  };

  const selectCombo = (combo: PosCombo) => {
    // Add each combo item as a configured line item
    for (const item of combo.items) {
      const product = products.find((p) => p.productId === item.productId);
      if (!product) continue;

      // Find the variant if specified
      const variant = item.variantId
        ? product.variants.find((v) => v.id === item.variantId)
        : product.variants[0];

      addProduct(product, {
        qty: item.quantity,
        variant: variant ?? product.variants[0],
      });
    }
  };

  const onSaleSuccess = async (
    sale: { id: string; saleNumber: string; locationName: string; legends?: string[] },
    payload: PosSalePayload
  ) => {
    setPaymentOpen(false);
    clearTicket();
    setLastSale({ sale, payload });
    void refresh();
    swalToast(`Venta ${sale.saleNumber} registrada`);
  };

  const printReceipt = () => {
    if (lastSale) {
      window.open(`/api/pos/ticket/${lastSale.sale.id}?paper=${ticketPaper}`, "_blank");
    }
  };

  return (
    <SupervisorProvider>
      {/* Safe areas: tablet en PWA/standalone con notch e home indicator. */}
      <div className="flex h-dvh flex-col bg-background pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-foreground">
        <StationBar className="mx-3 mt-2" />
        <PosHeader
          canOperateCash={canOperateCash}
          canViewAgenda={canViewAgenda}
          canViewReservations={canViewReservations}
          onOpenCatalogs={() => setCatalogsOpen(true)}
          onOpenCash={() => setCashOpen(true)}
          // Solo los modos con mesa/cocina ofrecen la guía en el menú.
          onOpenGuide={
            orgMode === "food_service" || orgMode === "hybrid"
              ? () => setGuideOpen(true)
              : undefined
          }
        />
        {/* Guía de roles para food/hybrid (mesero/cocina): Mesas + KDS. */}
        {(orgMode === "food_service" || orgMode === "hybrid") && (
          <PosRoleGuide
            orgMode={orgMode}
            open={guideOpen}
            onOpenChange={setGuideOpen}
          />
        )}

        {/* El inset inferior lo aplica cada panel que toca el borde (ticket y catálogo): así no se suma dos veces. */}
        <main className="flex min-h-0 flex-1">
          {/* key: al girar la tablet se remonta la instancia del eje correcto
              y restaura el reparto guardado de esta sucursal en ese eje. */}
          <PosSplit
            key={stacked ? "v" : "h"}
            variant={stacked ? "stacked" : "wide"}
            locationId={catalog.location?.id || "default"}
            catalogCollapsed={catalogCollapsed}
            onToggleCollapsed={() => setCatalogCollapsed((v) => !v)}
            onSelect={selectProduct}
            onSelectCombo={selectCombo}
            onEditLine={openLineEdit}
            onOpenCustomer={() => setCustomerOpen(true)}
            onOpenDiscount={() => setDiscountOpen(true)}
            onCheckout={() => startCheckout(() => setPaymentOpen(true))}
            onSplitBill={(parts) =>
              startCheckout(() => {
                setSplitParts(parts)
                setPaymentOpen(true)
              })
            }
          />
        </main>
      </div>

      <BulkModal
        open={!!bulkTarget}
        product={bulkTarget?.product ?? null}
        editing={bulkTarget?.editing}
        onClose={() => setBulkTarget(null)}
        onConfirm={confirmBulk}
      />

      <VariantDialog
        product={variantTarget}
        onClose={() => {
          setVariantTarget(null);
          setEditingLine(null);
        }}
        onSelect={(variant) => {
          if (!variantTarget) return;
          setVariantTarget(null);
          if (editingLine) {
            usePosStore.getState().changeItemVariant(editingLine.key, variantTarget, variant);
            setEditingLine(null);
            return;
          }
          const hasApplicableOptions = variantTarget.options.some(
            (option) => !option.appliesToVariantId || option.appliesToVariantId === variant.id
          );
          if (variantTarget.hasOptions && hasApplicableOptions) {
            // Personalizado: tras elegir el tamaño, sigue el constructor.
            openBuilderWithVariant(variantTarget, variant.id);
          } else {
            addProduct(variantTarget, { variant });
          }
        }}
      />

      <CustomerModal open={customerOpen} onClose={closeCustomer} prompt={customerPrompt} onSkip={skipCustomer} />
      <DiscountDialog open={discountOpen} onClose={() => setDiscountOpen(false)} />
      <PaymentDialog open={paymentOpen} onClose={() => { setPaymentOpen(false); setSplitParts(null) }} onSuccess={onSaleSuccess} splitParts={splitParts} />
      <ProductBuilder
        product={builderTarget}
        open={Boolean(builderTarget)}
        initial={builderInitial}
        submitLabel={editingLine ? "Actualizar" : undefined}
        onClose={() => {
          setBuilderTarget(null);
          setEditingLine(null);
        }}
        onAdd={(config) => {
          const line = {
            selectedOptions: config.selectedOptions,
            totalExtraPrice: config.totalExtraPrice,
            notes: config.notes,
            quantity: config.quantity,
          };
          if (editingLine) {
            usePosStore.getState().replaceConfiguredItem(editingLine.key, config.product as PosProduct, line);
            swalToast("Producto actualizado");
          } else {
            usePosStore.getState().addConfiguredItem(config.product as PosProduct, line);
          }
        }}
      />
      <CashRegisterPanel
        open={cashOpen}
        onClose={() => {
          setCashOpen(false);
          if (!usePosStore.getState().session) pendingAfterCash.current = null;
        }}
      />
      <DialogComponent
        open={cashPrompt}
        onOpenChange={(open) => {
          if (open) return;
          setCashPrompt(false);
          pendingAfterCash.current = null;
        }}
        icon={<LockKeyhole className="size-5 text-primary" />}
        title="Primero abre tu caja"
        description="Para cobrar necesitas tener la caja abierta. Tu ticket se queda como está."
        className="sm:max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => { setCashPrompt(false); pendingAfterCash.current = null; }}>Ahora no</Button>
            <Button
              onClick={() => {
                setCashPrompt(false);
                setCashOpen(true);
              }}
            >
              Abrir caja
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Abrir la caja es decir con cuánto dinero empiezas el día (el <strong>fondo</strong> para dar cambio). Al terminar, la cierras y el sistema te dice si el dinero cuadra.
          Si no te deja abrirla, pídele a tu encargado que lo haga o que te dé el permiso.
        </p>
      </DialogComponent>
      <CatalogsModal open={catalogsOpen} onClose={() => setCatalogsOpen(false)} onSelectProduct={selectProduct} />

      <DialogComponent
        open={!!lastSale}
        onOpenChange={(o) => !o && setLastSale(null)}
        icon={<CheckCircle2 className="size-5 text-success-ink" />}
        title="Venta completada"
        description="Revisa el ticket e imprime o continúa con un nuevo ticket."
        className="sm:max-w-sm"
        footerClassName="gap-2"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground"
              onClick={() => {
                // Misma ventana (en la PWA un enlace nuevo abriría el navegador).
                if (lastSale) router.push(`/admin/sales?q=${encodeURIComponent(lastSale.sale.saleNumber)}`);
              }}
            >
              Devolución
            </Button>
            <Button variant="outline" onClick={printReceipt} className="flex-1">
              <Printer className="size-4" /> Imprimir
            </Button>
            {lastSale && <WhatsAppTicketButton kind="sale" id={lastSale.sale.id} className="flex-1" />}
            <Button onClick={() => setLastSale(null)} className="flex-1">
              Nuevo ticket
            </Button>
          </>
        }
      >
          {lastSale && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border bg-muted/40 p-2 text-xs">
                <span className="font-medium">Papel de la impresora</span>
                <div className="flex gap-1" role="group" aria-label="Ancho del papel">
                  {([58, 80] as const).map((paper) => (
                    <Button key={paper} type="button" size="sm" variant={ticketPaper === paper ? "default" : "ghost"} className="h-8" onClick={() => chooseTicketPaper(paper)}>{paper} mm</Button>
                  ))}
                </div>
              </div>
            <Receipt
              sale={lastSale.sale}
              payload={lastSale.payload}
              cashierName={catalog.cashier.name}
              registerName={catalog.session?.registerName}
              company={catalog.company}
              customer={selectCustomer(lastSale.payload.customerId ?? null)}
              paperWidth={ticketPaper}
            />
            </div>
          )}
      </DialogComponent>
    </SupervisorProvider>
  );
}
