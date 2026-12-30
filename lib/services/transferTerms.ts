/**
 * Transfer terms shown before money moves: per-transaction limits, the
 * quote's rate lock, and plain-language copy for bank top-up instructions.
 *
 * Rule: never invent a number. Limits come from the partner catalog, fees
 * and rates from the quote/preview. When a value is unknown we say when it
 * will be shown instead of estimating it.
 */

import type { CatalogProvider } from "@/lib/services/catalog";

export type AmountLimits = {
  min: number | null;
  max: number | null;
  currency: string;
};

/**
 * A fee charged *on top* of the amount, normalized for arithmetic.
 *
 * Returns 0 — not null — when the fee is unknown or unparseable, so a
 * balance check degrades to the old amount-only behaviour instead of
 * blocking a transfer over a number nobody quoted. A zero fee and an unknown
 * fee are the same thing to arithmetic; they are only different to the UI,
 * which is why that distinction lives in `components/money/FeeDisclosure`.
 */
export function feeOnTopUsd(fee: string | number | null | undefined): number {
  if (fee === null || fee === undefined) return 0;
  const n = typeof fee === "number" ? fee : Number(String(fee).replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Sum amount + fee without accumulating binary noise at the cent boundary. */
export function totalWithFee(amount: number, fee: number): number {
  return Math.round((amount + fee) * 1e6) / 1e6;
}

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Limits for the chosen provider, or — with no provider picked yet — the
 * widest range any enabled provider accepts. Null when the catalog publishes
 * none, so the UI shows nothing rather than a guess.
 */
export function providerLimits(
  providers: CatalogProvider[] | null | undefined,
  providerName: string,
  fallbackCurrency: string,
): AmountLimits | null {
  const list = providers ?? [];
  const wanted = providerName.trim().toLowerCase();
  const chosen = wanted
    ? list.filter(
        (p) => p.name.trim().toLowerCase() === wanted || p.code.trim().toLowerCase() === wanted,
      )
    : list;
  const pool = chosen.length ? chosen : list;
  let min: number | null = null;
  let max: number | null = null;
  let currency = "";
  const currencies = new Set<string>();
  for (const p of pool) {
    const lo = toNumber(p.min_amount);
    const hi = toNumber(p.max_amount);
    if (lo === null && hi === null) continue;
    if (lo !== null) min = min === null ? lo : Math.min(min, lo);
    if (hi !== null) max = max === null ? hi : Math.max(max, hi);
    const c = String(p.currency || fallbackCurrency).toUpperCase();
    currencies.add(c);
    if (!currency) currency = c;
  }
  if (min === null && max === null) return null;
  // Never merge bounds published in different currencies into one range.
  if (currencies.size > 1) return null;
  return { min, max, currency: currency || fallbackCurrency.toUpperCase() };
}

/**
 * Provider limits for a deposit, with the minimum raised to the platform's
 * minimum deposit in `currency`. Limits published in another currency give
 * way to that minimum, which is the one the amount field can check.
 */
export function withMinDeposit(
  limits: AmountLimits | null,
  minDeposit: unknown,
  currency: string,
): AmountLimits | null {
  const floor = toNumber(minDeposit);
  const code = currency.trim().toUpperCase();
  if (floor === null || !code) return limits;
  if (!limits || limits.currency !== code) return { min: floor, max: null, currency: code };
  return { ...limits, min: Math.max(limits.min ?? 0, floor) };
}

const USD_LIKE_ASSETS = new Set(["USD", "USDC", "USDT", "USC", "PYUSD", "DAI", "USDG", "USD1"]);

/**
 * The minimum deposit when the user types what they want to receive. Only
 * dollar assets are checked here; the quote checks any other asset.
 */
export function receiveMinDeposit(minDepositUsd: unknown, assetCode: string): AmountLimits | null {
  const min = toNumber(minDepositUsd);
  const code = assetCode.trim().toUpperCase();
  if (min === null || !USD_LIKE_ASSETS.has(code.split("_")[0])) return null;
  return { min, max: null, currency: code };
}

export function formatLimitAmount(n: number, currency: string): string {
  return `${currency} ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n)}`;
}

/** "Min KES 100 · Max KES 150,000" (either side may be absent). */
export function formatLimitsLine(limits: AmountLimits | null): string | null {
  if (!limits) return null;
  const parts: string[] = [];
  if (limits.min !== null) parts.push(`Min ${formatLimitAmount(limits.min, limits.currency)}`);
  if (limits.max !== null) parts.push(`Max ${formatLimitAmount(limits.max, limits.currency)}`);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * Inline check while typing. Returns a message only when the amount is a
 * real number outside the published range — never for an empty field.
 */
export function limitViolation(amount: string, limits: AmountLimits | null): string | null {
  if (!limits) return null;
  const n = toNumber(amount);
  if (n === null) return null;
  if (limits.min !== null && n < limits.min) {
    return `Minimum is ${formatLimitAmount(limits.min, limits.currency)} per transaction.`;
  }
  if (limits.max !== null && n > limits.max) {
    return `Maximum is ${formatLimitAmount(limits.max, limits.currency)} per transaction. Split larger amounts.`;
  }
  return null;
}

/**
 * Same check as {@link limitViolation}, but works when the box is in a
 * different currency than the published range — either direction: typing USD
 * against a BWP limit, or typing BWP against a USD limit (some providers
 * publish USD-denominated minimums/maximums even on a local-currency
 * corridor). `localPerUsdRate` is units of the corridor's local currency per
 * 1 USD — the same indicative rate used to show the "≈" equivalent line.
 * Only USD↔local is bridged; a third currency on either side skips the
 * check rather than guess a verdict. Without a rate we cannot convert either.
 */
export function limitViolationAcrossCurrencies(
  amount: string,
  amountCurrency: string,
  limits: AmountLimits | null,
  localPerUsdRate: number | null,
): string | null {
  if (!limits) return null;
  const typed = amountCurrency.trim().toUpperCase();
  if (typed === limits.currency) return limitViolation(amount, limits);
  if (!localPerUsdRate) return null;
  const n = toNumber(amount);
  if (n === null) return null;
  if (typed === "USD") {
    return limitViolation((n * localPerUsdRate).toFixed(2), limits);
  }
  if (limits.currency === "USD") {
    return limitViolation((n / localPerUsdRate).toFixed(2), limits);
  }
  return null;
}

/**
 * "Max" fill: the largest amount that still fits once the fee is added,
 * taken from the smaller of whatever USD figures are known (corridor max,
 * source wallet balance, …) and expressed in the currently typed currency.
 *
 * The fee is charged on top of the amount, so filling the raw balance leaves
 * nothing to pay it with: the backend rejects the transfer the client had
 * just declared fine. `feeUsd` is therefore subtracted from the binding
 * bound. When the corridor max — rather than the balance — is what binds,
 * that is marginally conservative, which is the safe direction to be wrong
 * in: the figure is always one the rails accept.
 *
 * Rounds the result DOWN to cents — never to nearest. A wallet balance often
 * carries more precision than its rounded display (true 34.7398 shown as
 * "34.74"); rounding the fill *up* to that display figure would exceed the
 * real balance and immediately trip the insufficient-balance check against
 * its own number.
 */
export function maxSendableAmount(
  usdCandidates: Array<number | null | undefined>,
  displayCurrency: string,
  localPerUsdRate: number | null,
  feeUsd?: string | number | null,
): string | null {
  const known = usdCandidates.filter((n): n is number => n != null);
  if (!known.length) return null;
  const usd = Math.min(...known) - feeOnTopUsd(feeUsd);
  if (usd <= 0) return null;
  const floorToCents = (n: number) => (Math.floor(n * 100) / 100).toFixed(2);
  if (displayCurrency.trim().toUpperCase() === "USD") return floorToCents(usd);
  if (!localPerUsdRate) return null;
  return floorToCents(usd * localPerUsdRate);
}

/** "4:05" until the quote expires, "0:00" once it has. Null without an expiry. */
export function formatCountdown(expiresAt: string | null | undefined, nowMs: number): string | null {
  if (!expiresAt) return null;
  const raw = expiresAt.trim();
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
  const end = Date.parse(hasZone ? raw : `${raw}Z`);
  if (!Number.isFinite(end)) return null;
  const left = Math.max(0, Math.floor((end - nowMs) / 1000));
  const m = Math.floor(left / 60);
  const s = left % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export type BankInstructionRow = { k: string; v: string };

/** Plain-text block for "Copy all details" / Share / Download. */
export function bankInstructionsText(params: {
  amount: string;
  currency: string;
  rows: BankInstructionRow[];
  arrival?: string;
}): string {
  const lines = [
    `Pay exactly ${params.amount} ${params.currency}`.trim(),
    ...params.rows.map((r) => `${r.k}: ${r.v}`),
  ];
  if (params.arrival) lines.push(`Arrival: ${params.arrival}`);
  return lines.join("\n");
}
