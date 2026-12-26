"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PAYOUT_CORRIDORS, PAYOUT_FEE_PERCENT } from "@/components/landing/landingTokens";
import { QK } from "@/lib/api/queryKeys";
import { dashboardApi } from "@/lib/services/dashboard";
import { cn } from "@/lib/utils";
import { flag } from "./flags";
import styles from "./landing.module.css";

function formatRate(value: number): string {
  const dp = value < 100 ? 4 : 2;
  return value.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

/**
 * The Payouts card's rate calculator from the site design. Reads the same
 * public /v1/exchange-rates the dashboard uses, refreshed every minute.
 * Fails closed: until a live rate arrives (or if the API is down) it shows
 * "—" instead of the design's sample numbers.
 */
export function RateCalculator() {
  const [amount, setAmount] = useState("1000");
  const [selected, setSelected] = useState(0);

  const ratesQuery = useQuery({
    queryKey: [QK.landingExchangeRates],
    queryFn: dashboardApi.exchangeRates,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
  });

  const corridor = PAYOUT_CORRIDORS[selected];
  const live = ratesQuery.data?.rates?.[corridor.code];
  const rate = typeof live === "number" && Number.isFinite(live) && live > 0 ? live : null;
  const amountNum = parseFloat(amount.replace(/,/g, "")) || 0;

  return (
    <div className={styles.rate}>
      <div className={styles.rateRow}>
        <input
          className={styles.rateInput}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          aria-label="Amount in USD"
        />
        <span className={styles.rateCcy}>USD</span>
      </div>
      <div className={styles.rateChips} role="group" aria-label="Payout currency">
        {PAYOUT_CORRIDORS.map((c, i) => (
          <button
            key={c.code}
            type="button"
            className={cn(styles.rateChip, i === selected && styles.rateChipOn)}
            aria-pressed={i === selected}
            onClick={() => setSelected(i)}
          >
            <div className={cn(styles.rateFlag, flag(c.iso))} />
            <span className={styles.rateChipLabel}>{c.code}</span>
          </button>
        ))}
      </div>
      <div className={styles.rateResult} aria-live="polite">
        <span className={styles.rateOut}>
          <span>
            {rate === null
              ? `— ${corridor.code}`
              : `${(amountNum * rate).toLocaleString(undefined, { maximumFractionDigits: 0 })} ${corridor.code}`}
          </span>
        </span>
        <span className={styles.rateLine}>
          <span>{rate === null ? `1 USD = — ${corridor.code}` : `1 USD = ${formatRate(rate)} ${corridor.code}`}</span>
          {" · Fee "}
          <span>{PAYOUT_FEE_PERCENT}</span>
        </span>
      </div>
    </div>
  );
}
