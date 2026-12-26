"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/lib/auth/permissions";
import type { SaleSource } from "@/lib/pos/sale-source";

/** Lleva la orden, cita o renta al ticket del POS para sumarle productos y cobrar todo junto. */
export function ChargeInPosButton({ type, id, className }: SaleSource & { className?: string }) {
  const { data: session } = useSession();
  if (!session || !hasPermission(session, "pos.use")) return null;
  return (
    <Button asChild variant="outline" className={className}>
      <Link href={`/pos?cobrar=${type}:${id}`}>
        <ShoppingCart className="size-4" /> Cobrar en POS
      </Link>
    </Button>
  );
}
