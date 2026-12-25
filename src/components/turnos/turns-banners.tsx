"use client";

import { useEffect, useState } from "react";
import { Gift, Megaphone, Percent } from "lucide-react";
import type { TurnBanner } from "@/lib/service-orders/turns-banners";
import { money } from "@/lib/pos/money";
import { cn } from "@/lib/utils";

const ROTATE_MS = 8_000;
const KIND = { promotion: { label: "Promoción", icon: Percent }, combo: { label: "Combo", icon: Gift }, notice: { label: "Aviso", icon: Megaphone } };

/** Franja de anuncios de la pantalla de turnos: uno a la vez, rotando. */
export function TurnsBanners({ items }: { items: TurnBanner[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), ROTATE_MS);
    return () => clearInterval(timer);
  }, [items.length]);

  if (!items.length) return null;
  const at = index % items.length;
  const banner = items[at];
  const { label, icon: Icon } = KIND[banner.kind];

  return (
    <section aria-label="Promociones y avisos" className="flex h-36 items-stretch overflow-hidden rounded-2xl bg-card ring-1 ring-border sm:h-48">
      {banner.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={banner.imageUrl} alt="" className="w-2/5 max-w-sm shrink-0 object-cover" />
      ) : (
        <div className="flex w-28 shrink-0 items-center justify-center bg-primary text-primary-foreground sm:w-48">
          <Icon className="size-12 sm:size-16" />
        </div>
      )}
      <div key={banner.id} className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
          <Icon className="size-4" /> {label}
        </p>
        <p className="line-clamp-2 text-lg font-bold sm:text-3xl">{banner.title}</p>
        {banner.text && <p className="line-clamp-1 text-sm text-muted-foreground sm:line-clamp-2 sm:text-lg">{banner.text}</p>}
      </div>
      {banner.price !== null && <p className="self-center pr-4 text-2xl font-black tabular-nums text-primary sm:pr-8 sm:text-4xl">{money(banner.price)}</p>}
      {items.length > 1 && (
        <div className="flex flex-col justify-center gap-1.5 pr-3" aria-hidden>
          {items.map((b, i) => (
            <span key={b.id} className={cn("size-1.5 rounded-full", i === at ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
      )}
    </section>
  );
}
