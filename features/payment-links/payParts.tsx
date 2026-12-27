"use client";

import { useEffect, useState } from "react";
import { Initials } from "@/components/patterns/flow";
import { countryName } from "@/lib/data/isoCountries";
import type { PayOption, PublicLink } from "@/lib/services/paymentLinks";

const ELEMENTPAY_URL = "https://www.elementpay.net";

/** What the payer typed, kept so the waiting screen can say where we sent the request. */
export type Contact = { email?: string; phone?: string };

export const placeName = (option: PayOption) =>
  option.countryCode ? (countryName(option.countryCode) ?? option.countryCode) : "Any country";

export function PoweredBy() {
  return (
    <a
      href={ELEMENTPAY_URL}
      target="_blank"
      rel="noopener"
      className="inline-flex min-h-11 items-center font-semibold text-muted-foreground underline underline-offset-4 outline-none hover:text-link focus-visible:shadow-focus"
    >
      Powered by ElementPay
    </a>
  );
}

export function Merchant({ link }: { link: PublicLink }) {
  return (
    <div className="flex items-center gap-3">
      <Initials name={link.businessName} />
      <div className="min-w-0">
        <span className="block text-label font-bold uppercase tracking-label text-subtle-foreground">{link.businessName}</span>
        <h1 className="font-display text-headline font-bold tracking-title">{link.title}</h1>
        {link.description ? <p className="text-body-lg text-muted-foreground">{link.description}</p> : null}
      </div>
    </div>
  );
}

export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

