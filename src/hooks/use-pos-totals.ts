"use client";

import { useMemo } from "react";
import { usePosStore, selectCustomer } from "@/stores/pos-store";
import { computeTotals, pointsToMoney, type PricingLine } from "@/lib/pos/pricing";
import { getWeekdaysNumber } from "@/lib/pos/pricing-schedule";
import { customerMayUsePromotion } from "@/lib/promotions/customer-use";

export function usePosTotals() {
  const items = usePosStore((s) => s.items);
  const promotions = usePosStore((s) => s.promotions);
  const promotionUses = usePosStore((s) => s.promotionUses);
  const customerId = usePosStore((s) => s.customerId);
  const manualDiscount = usePosStore((s) => s.manualDiscount);
  const coupon = usePosStore((s) => s.coupon.result);
  const pointsRedeemed = usePosStore((s) => s.pointsRedeemed);
  const loyalty = usePosStore((s) => s.loyalty);
  const loyaltyRedeems = usePosStore((s) => s.loyaltyRedeems);
  const warrantyRedeems = usePosStore((s) => s.warrantyRedeems);
  const sourceDiscount = usePosStore((s) => s.source?.discount ?? null);

  return useMemo(() => {
    const customer = selectCustomer(customerId);
    const lines: PricingLine[] = items.map((i) => ({
      key: i.key,
      qty: i.qty,
      unitPrice: i.unitPrice,
      taxRate: i.taxRate,
      productId: i.productId,
      variantId: i.variantId,
      categoryId: i.categoryId,
    }));

    const totals = computeTotals({
      lines,
      promotions: promotions.filter((promotion) => customerMayUsePromotion(
        promotion.maxUsesPerCustomer, customerId,
        promotionUses.find((usage) => usage.customerId === customerId && usage.promotionId === promotion.id)?.usesCount ?? 0
      )),
      customer,
      manualDiscount,
      coupon,
      pointsRedeemedValue: pointsToMoney(pointsRedeemed, loyalty.pointValue),
      pointsPerCurrency: loyalty.pointsPerCurrency,
      loyaltyRedeems,
      warrantyRedeems,
      fixedDiscount: sourceDiscount,
    });

    // 6.8 – Promoción "cupón para la próxima compra".
    const now = new Date();
    const nextPurchase = promotions.find(
      (p) =>
        customerMayUsePromotion(p.maxUsesPerCustomer, customerId, promotionUses.find((usage) => usage.customerId === customerId && usage.promotionId === p.id)?.usesCount ?? 0) &&
        p.benefit === "next_purchase_coupon" &&
        (p.scope === "order" || p.scope === "category" || p.scope === "product") &&
        (!p.requiresCustomer || !!customer) &&
        totals.subtotal >= p.minAmount &&
        (getWeekdaysNumber(p.weekdays).length === 0 || getWeekdaysNumber(p.weekdays).includes(now.getDay()))
    );

    return {
      ...totals,
      items,
      customer,
      pointsRedeemed,
      pointsAvailable: customer?.points ?? 0,
      nextPurchaseCoupon: nextPurchase
        ? { promotionId: nextPurchase.id, amount: nextPurchase.value || Math.round(totals.payable * 0.1) }
        : null,
    };
  }, [items, promotions, promotionUses, customerId, manualDiscount, coupon, pointsRedeemed, loyalty, loyaltyRedeems, warrantyRedeems, sourceDiscount]);
}
