"use client";

import { useEffect, useState, type ReactNode } from "react";
import MbokaLogo from "@/components/brand/MbokaLogo";
import MbokaMark from "@/components/brand/MbokaMark";
import { Initials } from "@/components/patterns/flow";
import { cn } from "@/lib/utils";
import { countryName } from "@/lib/data/isoCountries";
import type { PayOption, PublicLink } from "@/lib/services/paymentLinks";

const ELEMENTPAY_URL = "https://www.elementpay.net";
const MBOKA_URL = "https://www.mboka.finance";

/** What the payer typed and agreed to, kept so the waiting screen and receipt can say it back. */
export type Contact = {
  email?: string;
  phone?: string;
  /** The named way to pay, e.g. "MTN Mobile Money". */
  label?: string;
  payAmount?: string;
  payCurrency?: string;
  receiveAmount?: string;
  receiveCurrency?: string;
};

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

/**
 * The page frame: Mboka (a link to mboka.finance) on the left, where the payer
 * is paying from on the right. A panel on desktop, edge to edge on a phone.
 */
export function PayShell({ aside, wide, children }: { aside?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <main data-slot="pay-page" className="relative flex min-h-dvh flex-col text-foreground desktop:items-center desktop:justify-center desktop:p-8">
      <div
        className={cn(
          "relative z-10 mx-auto flex w-full flex-1 flex-col gap-3.5 px-4 pt-3.5",
          "desktop:flex-none desktop:rounded-3xl desktop:border desktop:border-border desktop:bg-card desktop:p-8 desktop:shadow-modal",
          wide ? "max-w-lg desktop:max-w-5xl" : "max-w-lg",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <a
            href={MBOKA_URL}
            target="_blank"
            rel="noopener"
            aria-label="Mboka, opens in a new tab"
            className="inline-flex min-h-11 items-center rounded-sm no-underline outline-none focus-visible:shadow-focus [&_.ep-logo\_\_word]:underline [&_.ep-logo\_\_word]:underline-offset-2 [&_.ep-logo\_\_word]:pb-1 hover:[&_.ep-logo\_\_word]:text-link"
          >
            <MbokaLogo size={28} />
          </a>
          {aside ?? <span className="text-caption text-subtle-foreground">Secure payment</span>}
        </div>
        {children}
      </div>
    </main>
  );
}

/** A single-column state: who is asking, then what happened. */
export function Lone({ link, children }: { link?: PublicLink; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3.5 pb-6 desktop:pb-0">
      {link ? <Merchant link={link} /> : null}
      {children}
      <p className="mt-auto pt-3 text-center text-caption text-subtle-foreground">
        Payments are processed by Mboka. Mboka never sees your banking password.
        <br />
        <PoweredBy />
      </p>
    </div>
  );
}

const MARK_ICONS = {
  bad: "M6 6l12 12M18 6L6 18",
  wait: "M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z",
} as const;

export function Center({
  mark,
  title,
  children,
  actions,
  role = "status",
}: {
  mark: "spin" | "ok" | "bad" | "wait";
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <div role={role} className="flex flex-col items-center gap-3 px-2 py-6 text-center">
      {mark === "spin" || mark === "ok" ? (
        <span aria-hidden className="flex size-20 items-center justify-center rounded-pill bg-accent">
          <MbokaMark size={44} title={null} spin={mark === "spin"} motion={mark === "ok" ? "settlement" : "static"} />
        </span>
      ) : (
        <span
          aria-hidden
          className={cn(
            "flex size-14 items-center justify-center rounded-pill",
            mark === "bad" ? "bg-destructive-tint text-destructive" : "bg-muted text-muted-foreground",
          )}
        >
          <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d={MARK_ICONS[mark]} />
          </svg>
        </span>
      )}
      <h2 className="font-display text-page-sm font-bold leading-heading tracking-heading">{title}</h2>
      <div className="max-w-md text-lead leading-body text-muted-foreground">{children}</div>
      {actions ? <div className="flex w-full flex-col items-stretch gap-2 pt-1">{actions}</div> : null}
    </div>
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

