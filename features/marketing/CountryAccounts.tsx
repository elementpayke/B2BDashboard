"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";

export type CountryAccount = {
  /** Country or currency zone, e.g. "Kenya", "West Africa (UEMOA)". */
  name: string;
  region: string;
  /** ISO 4217 code, e.g. "KES". */
  code: string;
  /** Currency name, e.g. "Kenyan shilling". */
  currency: string;
  flagSrc: string;
  /** What the local bank details are (account number, IBAN, CLABE…). Empty = balance account. */
  details: string[];
  /** Account page, when Mboka has one for this currency. */
  href?: string;
};

/**
 * Accounts by country: region filter, search, and one card per country with
 * its flag, currency and what the account comes with. Status is never colour
 * alone: every chip carries its own label.
 */
export function CountryAccounts({ accounts }: { accounts: CountryAccount[] }) {
  const regions = useMemo(() => Array.from(new Set(accounts.map((a) => a.region))), [accounts]);
  const [region, setRegion] = useState("All");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = accounts.filter(
    (a) =>
      (region === "All" || a.region === region) &&
      (!q || [a.name, a.code, a.currency, a.region, ...a.details].some((v) => v.toLowerCase().includes(q))),
  );

  return (
    <div data-slot="country-accounts" className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 desktop:flex-row desktop:items-end desktop:justify-between">
        <h2 className="font-display text-page-sm leading-heading tracking-heading text-foreground">
          {accounts.length} account currencies.
        </h2>
        <div className="w-full desktop:max-w-80">
          <Input
            type="search"
            aria-label="Search country or currency"
            placeholder="Search country or currency"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </div>
      </div>

      <div role="group" aria-label="Filter by region" className="flex flex-wrap gap-2">
        {["All", ...regions].map((r) => (
          <Button
            key={r}
            size="sm"
            variant={region === r ? "primary" : "secondary"}
            aria-pressed={region === r}
            className="h-11"
            onClick={() => setRegion(r)}
          >
            {r}
          </Button>
        ))}
      </div>

      <p className="sr-only" role="status">
        {shown.length} of {accounts.length} shown
      </p>

      {shown.length === 0 ? (
        <EmptyState
          title="No match"
          description="Try a country name or a currency code such as KES or EUR."
        />
      ) : (
        <ul className="grid list-none grid-cols-1 gap-3 p-0 desktop:grid-cols-3">
          {shown.map((a) => (
            <li key={`${a.code}-${a.name}`} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- static design asset with fixed size */}
                <img
                  src={a.flagSrc}
                  alt=""
                  width={32}
                  height={24}
                  loading="lazy"
                  decoding="async"
                  className="h-6 w-8 shrink-0 rounded-xs object-cover shadow-hairline"
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <h3 className="truncate font-display text-title font-bold text-foreground">{a.name}</h3>
                  <span className="truncate text-caption text-muted-foreground">{a.region}</span>
                </div>
                <span className="shrink-0 font-mono text-body text-link" title={a.currency}>
                  {a.code}
                </span>
              </div>

              <ul className="flex list-none flex-wrap gap-2 p-0">
                <li className="rounded-md border border-border bg-background px-2.5 py-1.5 text-body text-foreground">
                  {a.currency.charAt(0).toUpperCase() + a.currency.slice(1)}
                </li>
                {a.details.map((d) => (
                  <li key={d} className="rounded-md border border-border bg-background px-2.5 py-1.5 text-body text-foreground">
                    {d}
                  </li>
                ))}
                <li className="rounded-md bg-accent px-2.5 py-1.5 text-body text-accent-foreground">
                  {a.details.length ? "Local bank details" : "Hold and convert"}
                </li>
              </ul>

              {a.href ? (
                <Link
                  href={a.href}
                  className="mt-auto inline-flex min-h-11 items-center gap-1.5 font-display text-body-lg font-bold text-link no-underline hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                >
                  Open {a.code} account <span aria-hidden>→</span>
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
