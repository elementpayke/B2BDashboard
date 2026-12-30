"use client";

import * as React from "react";
import CoinMark, { isCoinMarkAsset } from "@/components/brand/CoinMark";
import { Flag } from "@/components/patterns/flow";
import { cn } from "@/lib/utils";
import { flagUrl, initials, type RecipientRoute } from "@/lib/services/recipients";

/** Initials avatar. Decorative: the name is always beside it. */
export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-pill bg-accent font-display font-bold text-accent-foreground",
        size === "lg" ? "size-14 text-title" : "size-10 text-body-lg",
      )}
    >
      {initials(name)}
    </span>
  );
}

/** Country flag for a fiat method, the coin for a wallet. Decorative. */
export function MethodMark({ route, size = "sm" }: { route: Pick<RecipientRoute, "country_code" | "currency" | "method_type">; size?: "sm" | "md" }) {
  const flag = flagUrl(route.country_code);
  if (flag) return <Flag url={flag} className={size === "md" ? "size-6" : "size-4"} />;
  const coin = String(route.currency ?? "").toUpperCase();
  if (route.method_type === "crypto" && isCoinMarkAsset(coin)) {
    return <CoinMark asset={coin} size={size === "md" ? 24 : 16} title={null} />;
  }
  return null;
}

/** "🇰🇪 M-Pesa" chip for a table cell. */
export function MethodChip({ route, title }: { route: RecipientRoute; title: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-xs bg-muted px-2 py-1 text-dense font-semibold text-foreground">
      <MethodMark route={route} />
      <span className="truncate">{title}</span>
    </span>
  );
}

/** Two-line option card that toggles (Individual / Business, a payment method). */
export function OptionCard({
  title,
  desc,
  pressed,
  onClick,
  leading,
}: {
  title: string;
  desc?: string;
  pressed: boolean;
  onClick: () => void;
  leading?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left outline-none",
        "transition-[background-color,border-color] duration-150 ease-standard focus-visible:shadow-focus",
        pressed ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted",
      )}
    >
      {leading}
      <span className="flex min-w-0 flex-col">
        <span className="font-display text-body-lg font-bold text-foreground">{title}</span>
        {desc ? <span className="text-body text-muted-foreground">{desc}</span> : null}
      </span>
    </button>
  );
}

/** Uppercase section label inside the drawer and dialogs. */
export function SectionTitle({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="text-label font-bold uppercase tracking-label text-subtle-foreground">
      {children}
    </h3>
  );
}
