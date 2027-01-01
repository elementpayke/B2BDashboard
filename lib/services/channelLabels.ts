/**
 * Customer-facing channel labels. Aggregator / institution brands (Yellowcard,
 * M-Pesa, partner banks) stay internal for routing (`networkId`, catalog ids)
 * and must not headline the dashboard.
 */

export type RailKind = "mobile" | "bank" | "crypto" | string;

const AGGREGATOR_SLUGS = new Set([
  "yellowcard",
  "yellow card",
  "yc",
  "modulr",
  "clearbank",
  "circle",
]);

/** Rail-level label used across deposit / send / activity. */
export function channelLabelForRail(railType: RailKind | undefined | null): string {
  const type = (railType || "").toLowerCase();
  if (type === "mobile" || type === "momo") return "Mobile money";
  if (type === "bank") return "Bank transfer";
  if (type === "crypto") return "Stablecoin";
  return "Local transfer";
}

/**
 * True when a provider string is an aggregator slug or otherwise unsafe to
 * show as a counterparty title (e.g. order.provider = "yellowcard").
 */
export function isInternalProviderName(value: string | null | undefined): boolean {
  const raw = value?.trim();
  if (!raw) return true;
  const normalized = raw.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (AGGREGATOR_SLUGS.has(normalized)) return true;
  // Single-token lowercase slugs from aggregators (no spaces, no digits).
  if (/^[a-z]+$/.test(normalized) && normalized.length <= 16) return true;
  return false;
}

/**
 * PSP, aggregator and partner-ledger brands. These must never appear as a
 * counterparty, network or reference on a transaction, in the list or in a
 * receipt. Rail names (M-Pesa, bank names) are not listed here; they are the
 * customer-facing payment method.
 */
const PARTNER_BRAND_PATTERN =
  /\b(nuvion|yellow\s?card|modulr|clearbank|circle|stripe|rapyd|flutterwave|paystack|onafriq|dlocal|moonpay|transak|mercuryo)\b/i;

/**
 * Internal book-keeping slugs such as `book-transfer-inflow-for-<uuid>`:
 * lowercase, hyphenated, long. Real names and rails never look like this.
 */
function isInternalSlug(value: string): boolean {
  return value.length > 20 && /^[a-z0-9]+(-[a-z0-9]+){2,}$/.test(value);
}

/**
 * A counterparty, network or reference name that is safe to show to the
 * customer. Returns null for partner brands ("sent from Nuvion") and internal
 * slugs, so callers fall back to the generic workflow label.
 */
export function customerSafeName(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  if (PARTNER_BRAND_PATTERN.test(raw)) return null;
  if (isInternalSlug(raw)) return null;
  // Our own order labels ("O932 Elementpay fAJv6EfO") and internal ids
  // ("plp_4DSkj…") are not names a customer recognises.
  if (/\belementpay\b/i.test(raw)) return null;
  if (/^[a-z]{2,5}_[A-Za-z0-9]{4,}$/.test(raw)) return null;
  // Generic placeholders the backend uses when it has no real counterparty.
  if (/^wallet$/i.test(raw) || /^stablecoin send\b/i.test(raw)) return null;
  return raw;
}

/**
 * Prefer a human workflow title over raw provider / aggregator names.
 * Example: "yellowcard" → "Deposit · KES".
 *
 * Partner / institution brands are never used as the list title — they confuse
 * merchants about who they are transacting with.
 */
export function transactionPartyLabel(input: {
  direction: "in" | "out" | "unknown" | string;
  currency: string;
  provider?: string | null;
}): string {
  const kind =
    input.direction === "in" ? "Deposit" : input.direction === "out" ? "Payout" : "Transaction";
  const currency = (input.currency || "").toUpperCase() || "—";
  void input.provider;
  return `${kind} · ${currency}`;
}

/**
 * Soften catalog display names for chips / summaries while keeping the raw
 * name for `networkIdForProvider` lookups.
 */
export function displayChannelName(
  railType: RailKind | undefined | null,
  providerName: string | null | undefined,
): string {
  const rail = channelLabelForRail(railType);
  const name = providerName?.trim();
  if (!name) return rail;

  const lower = name.toLowerCase();
  if (isInternalProviderName(name)) return rail;
  if (/\bm-?pesa\b|\bairtel\b|\bmtn\b|\bmomo\b|\bopay\b|\bpalmpay\b|\btigo\b/.test(lower)) {
    return railType === "bank" ? rail : "Mobile money";
  }
  if (/\bbank\b|\beft\b|\bsepa\b|\bach\b|\bswift\b|\biban\b/.test(lower)) {
    return "Bank transfer";
  }
  // Institution legal names (NATIONAL BANK OF KENYA, NCBA Bank, …) → rail label.
  if (railType === "bank" || railType === "mobile" || railType === "momo") {
    return rail;
  }
  return rail;
}
