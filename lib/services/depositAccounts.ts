import { ApiRequestError, apiEnvelope } from "@/lib/apiClient";
import { isAllowlistedStellarStable } from "@/lib/config/stellarFeatures";
import { formatAccountBalance, pickAvailableBalance } from "@/lib/services/balances";
import { feeConsentFields, type AccountFeeConsent } from "@/lib/services/accountFees";

/**
 * Deposit ("currency") accounts — IBAN/bank coordinates issued by the provider.
 *
 * `POST /v1/iban/accounts` accepts **EUR and USD only** today
 * (`DepositAccountCreateIn._currency_allowed` in the backend). The Add Account
 * design lists many more, so the extras are rendered but disabled rather than
 * offered and then rejected — inviting a click that can only fail is worse
 * than showing the limit up front.
 */
export const SUPPORTED_IBAN_CURRENCIES = ["USD", "EUR"] as const;

export type CurrencyOption = {
  code: string;
  label: string;
  iso: string | null; // 2-letter, for the flag image — null when unknown
};

/** Order mirrors the Add Account mockup. */
export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: "USD", label: "US Dollar", iso: "us" },
  { code: "EUR", label: "Euro", iso: "eu" },
  { code: "GBP", label: "Pound Sterling", iso: "gb" },
  { code: "ZAR", label: "South African Rand", iso: "za" },
  { code: "CAD", label: "Canadian Dollar", iso: "ca" },
  { code: "AED", label: "UAE Dirham", iso: "ae" },
  { code: "NGN", label: "Nigerian Naira", iso: "ng" },
  { code: "GHS", label: "Ghanaian Cedi", iso: "gh" },
  { code: "KES", label: "Kenyan Shilling", iso: "ke" },
  { code: "TZS", label: "Tanzanian Shilling", iso: "tz" },
  { code: "AUD", label: "Australian Dollar", iso: "au" },
  // Rest of Nuvion's Add Account list (same order as app.nuvion.co). Only
  // selectable once eligibility `supported_accounts` lists them.
  { code: "NZD", label: "New Zealand Dollar", iso: "nz" },
  { code: "JPY", label: "Japanese Yen", iso: "jp" },
  { code: "CNY", label: "Chinese Yuan", iso: "cn" },
  { code: "HKD", label: "Hong Kong Dollar", iso: "hk" },
  { code: "ILS", label: "Israeli New Shekel", iso: "il" },
  { code: "MXN", label: "Mexican Peso", iso: "mx" },
  { code: "SEK", label: "Swedish Krona", iso: "se" },
  { code: "CHF", label: "Swiss Franc", iso: "ch" },
  { code: "NOK", label: "Norwegian Krone", iso: "no" },
  { code: "DKK", label: "Danish Krone", iso: "dk" },
  { code: "SGD", label: "Singapore Dollar", iso: "sg" },
  { code: "KRW", label: "South Korean Won", iso: "kr" },
  { code: "THB", label: "Thai Baht", iso: "th" },
  { code: "HUF", label: "Hungarian Forint", iso: "hu" },
  { code: "PLN", label: "Polish Zloty", iso: "pl" },
  { code: "RON", label: "Romanian Leu", iso: "ro" },
  { code: "CZK", label: "Czech Koruna", iso: "cz" },
  { code: "XOF", label: "West African CFA Franc", iso: null },
  { code: "XAF", label: "Central African CFA Franc", iso: null },
];

export function isCurrencySupported(
  code: string,
  supportedCurrencies: readonly string[] = SUPPORTED_IBAN_CURRENCIES,
): boolean {
  return supportedCurrencies.includes(code.trim().toUpperCase());
}

/**
 * One entry per currency/country/rail the backend currently allows this
 * business to open — from `GET /v1/iban/accounts/eligibility`. Absent/empty
 * on today's backend; the dashboard falls back to `SUPPORTED_IBAN_CURRENCIES`
 * until a Nuvion-backed rail beyond USD/EUR ships.
 */
export type SupportedAccountDescriptor = {
  currency: string;
  country_code?: string | null;
  rail_type: string;
  fields: string[];
  label?: string | null;
  monthly_maintenance_fee?: { amount: string; currency: string } | null;
};

/**
 * Resolves the live, backend-declared currency list, additive on top of the
 * static `SUPPORTED_IBAN_CURRENCIES` constant — this is what lets new
 * currencies appear with no frontend redeploy once backend adds them.
 *
 * `supported_accounts` is backend-declared *extra* rails, not the full list:
 * the backend's own `supported_rails.py` docstring is explicit that it "only
 * lists a rail ... beyond the EUR/USD the dashboard currently hardcodes."
 * Treating it as a replacement (as an earlier revision of this function did)
 * silently dropped USD/EUR from the Add Account picker the moment the
 * backend shipped its first additional rail (GBP) — confirmed live
 * 2026-10-13: a business with an open USD account saw Bank account creation
 * gated off entirely once `supported_accounts: [GBP]` started arriving.
 */
export function supportedCurrenciesFromEligibility(
  eligibility: DepositAccountEligibility | null | undefined,
): readonly string[] {
  const codes: string[] = [...SUPPORTED_IBAN_CURRENCIES];
  for (const descriptor of eligibility?.supported_accounts ?? []) {
    const code = (descriptor?.currency || "").trim().toUpperCase();
    if (code && !codes.includes(code)) codes.push(code);
  }
  return codes;
}

/**
 * How many open accounts a business may hold in one currency.
 *
 * The banking provider decides this, not the dashboard: the backend forwards it
 * as `max_accounts_per_currency`. A backend that doesn't send it yet means one
 * per currency, which every provider supports.
 */
export function maxAccountsPerCurrency(
  eligibility: { max_accounts_per_currency?: number | null } | null | undefined,
): number {
  const raw = Number(eligibility?.max_accounts_per_currency);
  return Number.isInteger(raw) && raw >= 1 ? raw : 1;
}

/**
 * Open accounts per ISO currency. Counts distinct account ids, so the same
 * account listed twice (it can arrive under two entity ids) counts once.
 */
export function fiatAccountCounts(
  accounts: Array<{ id?: string | null; currency?: string | null }>,
): Record<string, number> {
  const seen = new Set<string>();
  const counts: Record<string, number> = {};
  for (const account of accounts) {
    const code = (account.currency || "").trim().toUpperCase();
    if (!code) continue;
    const id = String(account.id ?? "").trim();
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    counts[code] = (counts[code] ?? 0) + 1;
  }
  return counts;
}

/** ISO currencies that already hold as many accounts as the provider allows. */
export function fullFiatCurrencyCodes(
  accounts: Array<{ id?: string | null; currency?: string | null }>,
  max: number,
): Set<string> {
  const limit = Number.isInteger(max) && max >= 1 ? max : 1;
  const full = new Set<string>();
  for (const [code, count] of Object.entries(fiatAccountCounts(accounts))) {
    if (count >= limit) full.add(code);
  }
  return full;
}

function sameAccountName(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = (a || "").trim().replace(/\s+/g, " ").toLowerCase();
  const right = (b || "").trim().replace(/\s+/g, " ").toLowerCase();
  return Boolean(left) && left === right;
}

/** Names already used by open accounts, per ISO currency. */
export function fiatAccountNamesByCurrency(
  accounts: Array<{ currency?: string | null; display_name?: string | null }>,
): Record<string, string[]> {
  const names: Record<string, string[]> = {};
  for (const account of accounts) {
    const code = (account.currency || "").trim().toUpperCase();
    const name = (account.display_name || "").trim();
    if (!code || !name) continue;
    (names[code] ??= []).push(name);
  }
  return names;
}

/** True when an open account in this currency already carries this name. */
export function isFiatAccountNameTaken(
  namesByCurrency: Record<string, readonly string[]> | null | undefined,
  currencyCode: string,
  name: string,
): boolean {
  const code = currencyCode.trim().toUpperCase();
  return (namesByCurrency?.[code] ?? []).some((taken) => sameAccountName(taken, name));
}

/**
 * What to call a fiat account in a picker: the name the customer gave it with
 * its currency ("Payroll · USD"), else "USD account". The currency stays in
 * the label because names only have to differ within one currency.
 */
export function fiatAccountLabel(account: {
  currency?: string | null;
  display_name?: string | null;
}): string {
  const name = (account.display_name || "").trim();
  const code = (account.currency || "").trim().toUpperCase();
  if (name) return code ? `${name} · ${code}` : name;
  return code ? `${code} account` : "Account";
}

/**
 * Selection key for a fiat account. By account id, because a currency can hold
 * several accounts; `fiat:USD` is still understood by `findFiatAccountByKey`.
 */
export function fiatAccountKey(account: {
  id?: string | null;
  currency?: string | null;
}): string {
  const id = String(account.id ?? "").trim();
  return `fiat:${id || (account.currency || "").trim().toUpperCase()}`;
}

/**
 * Resolve a `fiat:<account id>` key, or a legacy `fiat:<CURRENCY>` key, which
 * means the first account in that currency.
 */
export function findFiatAccountByKey<T extends { id?: string | null; currency?: string | null }>(
  accounts: readonly T[],
  key: string | null | undefined,
): T | null {
  if (!key || !key.startsWith("fiat:")) return null;
  const ref = key.slice("fiat:".length).trim();
  if (!ref) return null;
  return (
    accounts.find((a) => String(a.id ?? "").trim() === ref) ??
    accounts.find((a) => (a.currency || "").trim().toUpperCase() === ref.toUpperCase()) ??
    null
  );
}

/**
 * ISO currencies that already have a listed fiat deposit account.
 */
export function occupiedFiatCurrencyCodes(
  accounts: Array<{ currency?: string | null }>,
): Set<string> {
  const occupied = new Set<string>();
  for (const account of accounts) {
    const code = (account.currency || "").trim().toUpperCase();
    if (code) occupied.add(code);
  }
  return occupied;
}

export function isFiatCurrencyOccupied(
  accounts: Array<{ currency?: string | null }>,
  currencyCode: string,
): boolean {
  const code = currencyCode.trim().toUpperCase();
  if (!code) return false;
  return occupiedFiatCurrencyCodes(accounts).has(code);
}

/**
 * Rail chip for a fiat account card ("ACH · Wire · SWIFT"). US accounts carry
 * a routing and account number, not an IBAN (M-05).
 */
export function fiatRailLabel(code: string): string {
  const c = code.trim().toUpperCase();
  if (c === "EUR") return "IBAN · SEPA";
  if (c === "GBP") return "IBAN · Faster Pay";
  if (c === "USD") return "ACH · Wire · SWIFT";
  if (c === "KES") return "Mobile money";
  return "Bank transfer";
}

/** Flag-image ISO for a currency code, for the same chip/card UI used elsewhere. */
export function currencyIso(code: string | null | undefined): string | null {
  if (!code) return null;
  const norm = code.trim().toUpperCase();
  return CURRENCY_OPTIONS.find((c) => c.code === norm)?.iso ?? null;
}

/**
 * English name of an ISO 4217 code ("Ugandan Shilling" for UGX), or null when
 * the runtime doesn't know it. Used for currencies the backend offers before
 * `CURRENCY_OPTIONS` has an entry for them (L-10).
 */
export function isoCurrencyName(code: string): string | null {
  try {
    const name = new Intl.DisplayNames(["en"], { type: "currency" }).of(code);
    if (!name || name.toUpperCase() === code) return null;
    return name.replace(/\b\w/g, (ch) => ch.toUpperCase());
  } catch {
    return null;
  }
}

/** Human label for a currency code, falling back to the ISO name, then the raw code. */
export function currencyLabel(code: string | null | undefined): string {
  if (!code) return "—";
  const norm = code.trim().toUpperCase();
  return CURRENCY_OPTIONS.find((c) => c.code === norm)?.label ?? isoCurrencyName(norm) ?? norm;
}

/**
 * `CURRENCY_OPTIONS` plus a synthetic entry (its ISO name, or the raw code
 * when the runtime has none; no flag) for any backend-declared currency this dashboard has no display
 * metadata for yet — so a brand-new Nuvion-backed currency still renders in
 * the picker instead of being silently dropped.
 */
export function currencyOptionsFor(supportedCurrencies: readonly string[]): CurrencyOption[] {
  const known = new Set(CURRENCY_OPTIONS.map((c) => c.code));
  const extras: CurrencyOption[] = [];
  for (const raw of supportedCurrencies) {
    const code = raw.trim().toUpperCase();
    if (!code || known.has(code)) continue;
    known.add(code);
    extras.push({ code, label: isoCurrencyName(code) ?? code, iso: null });
  }
  return extras.length ? [...CURRENCY_OPTIONS, ...extras] : CURRENCY_OPTIONS;
}

export type StablecoinOption = { code: string; label: string };
export type NetworkOption = { code: string; label: string };

export const STABLECOIN_OPTIONS: StablecoinOption[] = [
  { code: "USDC", label: "USD Coin (USDC)" },
  { code: "USDT", label: "Tether (USDT)" },
  { code: "EURC", label: "EURC" },
];

/** Custodial create: USDC everywhere, plus allowlisted Stellar-only stables. */
export const SUPPORTED_STABLECOINS = ["USDC", "USDT", "EURC"] as const;

export function isStablecoinSupported(code: string): boolean {
  return networksForStablecoin(code).length > 0;
}

export const NETWORK_OPTIONS: NetworkOption[] = [
  { code: "STELLAR", label: "Stellar" },
  { code: "POLYGON", label: "Polygon" },
  { code: "BASE", label: "Base" },
  { code: "ETHEREUM", label: "Ethereum" },
];

/** Networks currently available for custodial stablecoin account creation. */
export const SUPPORTED_STABLECOIN_NETWORKS = ["BASE", "POLYGON", "STELLAR"] as const;

/** EVM networks that support both USDC and USDT. */
export const EVM_STABLECOIN_NETWORKS = ["BASE", "POLYGON"] as const;

export function isStablecoinNetworkSupported(code: string): boolean {
  return (SUPPORTED_STABLECOIN_NETWORKS as readonly string[]).includes(
    code.trim().toUpperCase(),
  );
}

/** Networks allowed for a given stablecoin when creating/sending. */
export function networksForStablecoin(currency: string): readonly string[] {
  const code = currency.trim().toUpperCase();
  if (code === "USDT") {
    return isAllowlistedStellarStable(code)
      ? SUPPORTED_STABLECOIN_NETWORKS
      : EVM_STABLECOIN_NETWORKS;
  }
  // Stellar is USDC's only home wallet — Base/Polygon are bridge networks
  // (CCTP), not separate accounts you can open or send an existing balance
  // from directly.
  if (code === "USDC") return ["STELLAR"];
  if (isAllowlistedStellarStable(code)) return ["STELLAR"];
  return [];
}

/** Every creatable (currency, network) slot. */
export function allSupportedStablecoinSlots(): { currency: string; network: string }[] {
  return SUPPORTED_STABLECOINS.flatMap((currency) =>
    networksForStablecoin(currency).map((network) => ({ currency, network })),
  );
}

export function isStablecoinSlotSupported(currency: string, network: string): boolean {
  return networksForStablecoin(currency).includes(network.trim().toUpperCase());
}

/**
 * Mirrors the backend's `DepositAccountOut` (`app/schema/deposit_accounts.py`).
 * `balance` is optional — partner fiat rails (e.g. Nuvion) return it on
 * `GET /partner/entities/{id}/accounts`; older responses omit it.
 */
export type DepositAccountStatus =
  | "active"
  | "pending"
  | "unavailable"
  | "deposit_unavailable"
  | "closed";

export type DepositAccountBalance = {
  available?: string | null;
  current?: string | null;
  currency?: string | null;
};

export type DepositAccount = {
  id?: string | null;
  /** Partner entity id that owns this deposit account (Cards / nested routes). */
  entity_id?: string | null;
  currency: string;
  status: DepositAccountStatus;
  account_holder_name?: string | null;
  iban?: string | null;
  bic?: string | null;
  /** US ACH/wire routing number. Distinct from `bic` — USD accounts only. */
  routing_number?: string | null;
  /** Generic local account number for non-IBAN rails (UK, Canada, Ghana, ...). */
  account_number?: string | null;
  /** UK local bank rail. */
  sort_code?: string | null;
  /** Canadian local bank rail — always paired with `transit_number`. */
  institution_number?: string | null;
  transit_number?: string | null;
  /** Ghana and similar local bank rails. */
  bank_code?: string | null;
  /** Mexico. */
  clabe?: string | null;
  bank_name?: string | null;
  display_name?: string | null;
  bank_address?: Record<string, unknown> | null;
  reference?: string | null;
  /**
   * The account's number inside the banking partner, shown as the Mboka
   * number. It exists before any bank details: on a `pending` account it
   * means transfers between own accounts and card funding already work.
   */
  internal_account_number?: string | null;
  destination_wallet?: string | null;
  destination_asset?: string | null;
  destination_network?: string | null;
  instructions?: string | null;
  last_updated_at?: string | null;
  balance?: DepositAccountBalance | null;
  /** Recurring charge for holding this account. Not available from Nuvion's
   * API today (only a boolean opt-out flag exists there) — this is Mboka's
   * own fee-schedule config once it ships. */
  monthly_maintenance_fee?: { amount: string; currency: string } | null;
  deposit_reference_required?: boolean | null;
  deposit_disclaimer?: string | null;
  domestic?: Record<string, unknown> | null;
  international?: Record<string, unknown> | null;
  /** Partner flag: no international wire coordinates (e.g. local-rail-only deposit). */
  domestic_deposit_only?: boolean | null;
};

function nonEmpty(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Flatten a partner bank_address object into one display line; omit if empty. */
export function formatBankAddress(
  address: Record<string, unknown> | null | undefined,
): string | null {
  if (!address || typeof address !== "object") return null;
  const preferred = [
    "line1",
    "line2",
    "street",
    "address",
    "city",
    "state",
    "region",
    "postal_code",
    "postcode",
    "zip",
    "country",
  ];
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const key of preferred) {
    const value = nonEmpty(address[key]);
    if (!value) continue;
    const norm = value.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    parts.push(value);
  }
  if (!parts.length) {
    for (const value of Object.values(address)) {
      const text = nonEmpty(value);
      if (!text) continue;
      const norm = text.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);
      parts.push(text);
    }
  }
  return parts.length ? parts.join(", ") : null;
}

/**
 * Overlay a fuller `GET /v1/iban/accounts` row onto a bootstrap stub.
 * Non-empty overlay fields win; missing overlay fields keep the stub.
 */
export function mergeDepositAccount(
  stub: DepositAccount | null | undefined,
  overlay: DepositAccount | null | undefined,
): DepositAccount | null {
  if (!stub && !overlay) return null;
  if (!overlay) return stub ?? null;
  if (!stub) return overlay;
  const merged: DepositAccount = { ...stub };
  (Object.keys(overlay) as (keyof DepositAccount)[]).forEach((key) => {
    const next = overlay[key];
    if (next == null) return;
    if (typeof next === "boolean") {
      (merged as Record<string, unknown>)[key as string] = next;
      return;
    }
    if (typeof next === "object" && !Array.isArray(next)) {
      (merged as Record<string, unknown>)[key as string] = next;
      return;
    }
    if (typeof next === "string" && !next.trim()) return;
    (merged as Record<string, unknown>)[key as string] = next;
  });
  return merged;
}

/** Apply ``POST …/sync`` result onto cached account rows (Refresh must not drop enrich fields). */
const SYNC_OVERLAY_NULLABLE: (keyof DepositAccount)[] = [
  "reference",
  "deposit_disclaimer",
  "deposit_reference_required",
  "domestic",
  "international",
  "domestic_deposit_only",
  "instructions",
];

function mergeSyncDepositAccount(stub: DepositAccount, synced: DepositAccount): DepositAccount {
  const merged = mergeDepositAccount(stub, synced) ?? synced;
  for (const key of SYNC_OVERLAY_NULLABLE) {
    if (Object.prototype.hasOwnProperty.call(synced, key) && synced[key] === null) {
      (merged as Record<string, unknown>)[key as string] = null;
    }
  }
  return merged;
}

export function applySyncedDepositAccount(
  accounts: DepositAccount[] | undefined,
  accountId: string,
  synced: DepositAccount,
): DepositAccount[] {
  const id = String(accountId).trim();
  if (!id) return accounts ?? [];
  if (!accounts?.length) return [synced];
  let found = false;
  const next = accounts.map((row) => {
    if (String(row.id ?? "").trim() !== id) return row;
    found = true;
    return mergeSyncDepositAccount(row, synced);
  });
  return found ? next : [...next, synced];
}

export type DepositAccountListResult = {
  accounts: DepositAccount[];
  /** Present once Mboka soft-fails KYB on the list endpoint (HTTP 200). */
  eligible?: boolean;
  verification_status?: string | null;
};

export type DepositAccountEligibility = {
  eligible: boolean;
  verification_status: string;
  /** Live currency/rail list — see `SupportedAccountDescriptor`. */
  supported_accounts?: SupportedAccountDescriptor[];
  /** Provider's limit on open accounts per currency — see `maxAccountsPerCurrency`. */
  max_accounts_per_currency?: number | null;
  /** Fee schedule the `monthly_maintenance_fee` figures came from. Sent back
   * as `fee_schedule_version` when the user accepts the fee. Not on bootstrap. */
  fee_schedule_version?: string | null;
  /** Upstream disclaimer copy for those figures. */
  fee_disclaimer?: string | null;
};

/**
 * A pending account that already exists at the banking partner. It can move
 * money between the business's own accounts and fund cards; only receiving
 * from outside waits for the bank details.
 */
export function isPendingButUsable(
  account: { status?: string | null; internal_account_number?: string | null } | null | undefined,
): boolean {
  if (!account) return false;
  return (
    (account.status || "").trim().toLowerCase() === "pending" &&
    Boolean((account.internal_account_number || "").trim())
  );
}

/** Status wording for an account, aware of the pending-but-usable case. */
export function describeDepositAccount(
  account: Pick<DepositAccount, "status" | "internal_account_number">,
): string {
  if (isPendingButUsable(account)) return "Open — no bank details yet";
  return describeDepositAccountStatus(account.status);
}

const STATUS_LABELS: Record<DepositAccountStatus, string> = {
  active: "Active",
  pending: "Pending — details being issued",
  unavailable: "Unavailable",
  deposit_unavailable: "Unavailable",
  closed: "Closed",
};

export function describeDepositAccountStatus(status: string | null | undefined): string {
  if (!status) return "Unknown";
  return STATUS_LABELS[status as DepositAccountStatus] ?? status;
}

/**
 * Groups a cleaned alphanumeric string into 4-character blocks, e.g. for
 * partial-IBAN display (`DE89 3704 ·· 4210`).
 */
function groupInFours(value: string): string {
  return value.match(/.{1,4}/g)?.join(" ") ?? value;
}

/**
 * Masks a long account identifier (IBAN, account number) down to its first
 * 8 and last 4 characters, matching the display style used elsewhere in the
 * dashboard's account cards. Short values are shown in full (grouped), since
 * there's nothing meaningful left to hide.
 */
export function maskAccountIdentifier(raw: string | null | undefined): string {
  if (!raw) return "—";
  const clean = raw.replace(/\s+/g, "").toUpperCase();
  if (clean.length <= 12) return groupInFours(clean);
  const head = groupInFours(clean.slice(0, 8));
  const tail = clean.slice(-4);
  return `${head} ·· ${tail}`;
}

export type DepositAccountCardView = {
  currency: string;
  name: string;
  iso: string | null;
  status: DepositAccountStatus;
  statusLabel: string;
  /** Masked IBAN/account number, or a fallback when coordinates aren't issued yet. */
  primaryDetail: string;
  /** Bank name / BIC, when available — secondary line under the primary detail. */
  secondaryDetail: string;
  /** Formatted available balance, or `—` when the partner did not return one. */
  balance: string;
  /** True when `balance` came from the partner (not a placeholder). */
  hasBalance: boolean;
};

/**
 * Format partner `balance.available` (preferred) or `balance.current` for UI.
 * Returns `—` when missing/unparseable — never invents a figure.
 */
export function formatDepositAccountBalance(
  account: Pick<DepositAccount, "currency" | "balance">,
): string {
  return formatAccountBalance(account.balance);
}

/**
 * Pure mapper from a raw `DepositAccountOut` to display-ready card fields.
 */
function publicBankName(value: string | null | undefined): string | null {
  const name = (value || "").trim();
  if (!name || /^nuv$/i.test(name)) return null;
  return name;
}

export function mapDepositAccountToCardView(account: DepositAccount): DepositAccountCardView {
  const primaryDetail = account.iban
    ? maskAccountIdentifier(account.iban)
    : account.status === "deposit_unavailable" || account.status === "unavailable"
      ? "Deposit rail unavailable"
      : publicBankName(account.bank_name) || account.instructions || "Details being issued";
  const secondaryDetail = [account.bic, account.account_holder_name]
    .filter((v): v is string => Boolean(v))
    .join(" · ");
  const balance = formatDepositAccountBalance(account);
  return {
    currency: account.currency,
    name: account.display_name?.trim() || currencyLabel(account.currency),
    iso: currencyIso(account.currency),
    status: account.status,
    statusLabel: describeDepositAccount(account),
    primaryDetail,
    secondaryDetail,
    balance,
    hasBalance: balance !== "—",
  };
}

export type DepositAccountDetailRow = {
  label: string;
  value: string;
  copyValue?: string;
};

/**
 * Pure mapper from a raw `DepositAccountOut` to the rows shown in the
 * account-detail modal. Omits any field the backend didn't return rather
 * than rendering an empty/placeholder row for it.
 */
/**
 * Routing/identifier fields in display order. One map entry per field is all
 * a new local bank rail needs — no per-currency branch required.
 */
const IDENTIFIER_FIELDS: Array<{ field: keyof DepositAccount; label: string }> = [
  { field: "iban", label: "IBAN" },
  { field: "bic", label: "BIC / SWIFT" },
  { field: "routing_number", label: "Routing number" },
  { field: "sort_code", label: "Sort code" },
  { field: "institution_number", label: "Institution number" },
  { field: "transit_number", label: "Transit number" },
  { field: "bank_code", label: "Bank code" },
  { field: "clabe", label: "CLABE" },
  { field: "account_number", label: "Account number" },
];

/**
 * True IBANs start with a 2-letter country code + 2 check digits (ISO 13616).
 * Cross River Bank's USD rail reuses the `iban` field for a plain US account
 * number (digits only) — label that "Account number" instead of "IBAN" so
 * the on-screen rows and the bank letter don't claim a format the value
 * isn't actually in.
 */
function isIbanFormat(value: string): boolean {
  return /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(value.replace(/\s+/g, ""));
}

function formatMonthlyFee(
  fee: DepositAccount["monthly_maintenance_fee"] | undefined,
): string | null {
  if (!fee) return null;
  const amount = nonEmpty(fee.amount);
  const currency = nonEmpty(fee.currency);
  if (!amount) return null;
  return currency ? `${amount} ${currency}/month` : `${amount}/month`;
}

export function buildDepositAccountDetailRows(account: DepositAccount): DepositAccountDetailRow[] {
  const rows: DepositAccountDetailRow[] = [];
  for (const { field, label } of IDENTIFIER_FIELDS) {
    const value = nonEmpty(account[field] as string | null | undefined);
    if (!value) continue;
    const resolvedLabel = field === "iban" && !isIbanFormat(value) ? "Account number" : label;
    rows.push({ label: resolvedLabel, value, copyValue: value });
  }
  const bankName = nonEmpty(account.bank_name);
  const holder = nonEmpty(account.account_holder_name);
  // The top-up reference and the internal account number are the same
  // number; the latter is all a pending account has.
  const reference = nonEmpty(account.reference) || nonEmpty(account.internal_account_number);
  const wallet = nonEmpty(account.destination_wallet);
  const bankAddress = formatBankAddress(account.bank_address);
  if (bankName) rows.push({ label: "Bank", value: bankName, copyValue: bankName });
  if (bankAddress) rows.push({ label: "Bank address", value: bankAddress, copyValue: bankAddress });
  if (holder) rows.push({ label: "Account name", value: holder, copyValue: holder });
  if (reference) {
    // White-label: never surface the underlying partner's name to merchants.
    rows.push({ label: "Mboka number", value: reference, copyValue: reference });
  }
  const monthlyFee = formatMonthlyFee(account.monthly_maintenance_fee);
  if (monthlyFee) {
    rows.push({ label: "Monthly fee", value: monthlyFee });
  }
  // Format through the shared helper so the detail row and the card view
  // never disagree (raw `25` vs formatted `25.00`) on the same account.
  if (pickAvailableBalance(account.balance)) {
    rows.push({
      label: "Available balance",
      value: `${formatAccountBalance(account.balance)} ${account.balance?.currency || account.currency}`,
    });
  }
  if (wallet) {
    rows.push({
      label: "Settles to wallet",
      value: wallet,
      copyValue: wallet,
    });
  }
  const asset = nonEmpty(account.destination_asset);
  const network = nonEmpty(account.destination_network);
  if (asset || network) {
    const parts = [asset, network].filter((part): part is string => Boolean(part));
    rows.push({ label: "Settlement asset", value: parts.join(" · ") });
  }
  return rows;
}

export type DepositAccountDetailSection = {
  title: string;
  rows: DepositAccountDetailRow[];
};

/**
 * `skipBankIdentity` leaves Bank/Bank address out of the rail-specific rows —
 * used whenever a caller is about to show them once in their own shared
 * section instead of repeating the same bank name/address inside every rail.
 */
function depositRowsFromRailGroup(
  group: Record<string, unknown>,
  currency: string,
  opts: { skipBankIdentity?: boolean } = {},
): DepositAccountDetailRow[] {
  const rows: DepositAccountDetailRow[] = [];
  const accountNumber = nonEmpty(group.account_number as string | undefined);
  const routingNumber = nonEmpty(group.routing_number as string | undefined);
  const sortCode = nonEmpty(group.sort_code as string | undefined);
  const bankCode = nonEmpty(group.bank_code as string | undefined);
  const swiftBic =
    nonEmpty(group.swift_bic as string | undefined) || nonEmpty(group.bic as string | undefined);
  if (accountNumber) {
    rows.push({ label: "Account number", value: accountNumber, copyValue: accountNumber });
  }
  if (routingNumber) {
    rows.push({ label: "Routing number", value: routingNumber, copyValue: routingNumber });
  }
  if (sortCode) rows.push({ label: "Sort code", value: sortCode, copyValue: sortCode });
  if (bankCode) {
    const label = currency.trim().toUpperCase() === "ZAR" ? "Branch code" : "Bank code";
    rows.push({ label, value: bankCode, copyValue: bankCode });
  }
  if (swiftBic) rows.push({ label: "SWIFT/BIC", value: swiftBic, copyValue: swiftBic });
  if (!opts.skipBankIdentity) {
    const bankName = nonEmpty(group.bank_name as string | undefined);
    const bankAddress = formatBankAddress(group.bank_address as Record<string, unknown> | null);
    if (bankName) rows.push({ label: "Bank", value: bankName, copyValue: bankName });
    if (bankAddress) rows.push({ label: "Bank address", value: bankAddress, copyValue: bankAddress });
  }
  return rows;
}

/** Pushes a single shared "Bank details" section when the bank identity was
 * left out of per-rail rows (via `skipBankIdentity`) — shown once instead of
 * once per rail, since it's the same bank either way. */
function pushBankIdentitySection(
  sections: DepositAccountDetailSection[],
  bankName: string | null,
  bankAddress: string | null,
): void {
  if (!bankName && !bankAddress) return;
  const rows: DepositAccountDetailRow[] = [];
  if (bankName) rows.push({ label: "Bank", value: bankName, copyValue: bankName });
  if (bankAddress) rows.push({ label: "Bank address", value: bankAddress, copyValue: bankAddress });
  sections.push({ title: "Bank details", rows });
}

function isDomesticDepositOnly(
  account: Pick<DepositAccount, "domestic_deposit_only">,
): boolean {
  return account.domestic_deposit_only === true;
}

export function formatDepositReferenceDisclaimer(
  reference: string,
  currency?: string | null,
): string {
  const ref = reference.trim();
  const cur = (currency || "").trim().toUpperCase();
  const tail = cur
    ? `Transfers without this reference may not credit your ${cur} balance.`
    : "Transfers without this reference may not credit your balance.";
  return `Include ${ref} in the payment reference when sending funds. ${tail}`;
}

/** Flat domestic coords when the partner set ``domestic_deposit_only`` without rail groups. */
function buildFlatDomesticRailSections(
  account: DepositAccount,
  otherRows: DepositAccountDetailRow[],
): DepositAccountDetailSection[] | null {
  if (account.domestic_deposit_only !== true) return null;
  const currency = (account.currency || "").trim();
  const accountNumber = nonEmpty(account.account_number) || nonEmpty(account.iban);
  if (!accountNumber) return null;

  const bankCode = nonEmpty(account.bank_code);
  const bankName = nonEmpty(account.bank_name);
  const domesticFields: Record<string, unknown> = {
    account_number: accountNumber,
    bank_name: bankName,
  };
  if (bankCode) domesticFields.bank_code = bankCode;

  const sections: DepositAccountDetailSection[] = [
    {
      title: "Domestic transfer",
      rows: depositRowsFromRailGroup(domesticFields, currency),
    },
  ];
  pushMbokaTransferSection(sections, otherRows);
  return sections;
}

/** One live sync when opening account detail — bootstrap no longer blocks on enrich (#338). */
export function needsDepositInstructionsSync(
  account: Pick<
    DepositAccount,
    | "id"
    | "status"
    | "reference"
    | "account_number"
    | "iban"
    | "deposit_disclaimer"
    | "deposit_reference_required"
  >,
): boolean {
  const id = String(account.id ?? "").trim();
  if (!id) return false;
  if ((account.status || "").trim().toLowerCase() !== "active") return false;
  const hasCoords = Boolean(nonEmpty(account.account_number) || nonEmpty(account.iban));
  if (!hasCoords) return false;
  const reference = nonEmpty(account.reference);
  const disclaimer = nonEmpty(account.deposit_disclaimer);
  if (reference && disclaimer) return false;
  if (reference && account.deposit_reference_required !== true) return false;
  if (!reference) return true;
  if (account.deposit_reference_required === true && !disclaimer) return true;
  return false;
}

/** Partner disclaimer, or fallback when ``deposit_reference_required`` is set without disclaimer text. */
export function resolveDepositDisclaimer(
  account: Pick<
    DepositAccount,
    "currency" | "reference" | "deposit_disclaimer" | "deposit_reference_required"
  >,
): string | null {
  const fromApi = nonEmpty(account.deposit_disclaimer);
  if (fromApi) return fromApi;
  if (account.deposit_reference_required !== true) return null;
  const reference = nonEmpty(account.reference);
  if (reference) return formatDepositReferenceDisclaimer(reference, account.currency);
  return (
    "Include your account payment reference when sending funds. " +
    "Use Refresh account if the reference is not shown below."
  );
}

const BANK_ROW_LABEL_RE =
  /^(iban|bic|swift|bank|account name|account number|routing number|sort code|institution number|transit number|bank code|clabe)/i;

/**
 * Field-driven grouping for the account-detail modal and bank letter.
 *
 * `routing_number` is the signal — not currency — that an account needs the
 * two-rail breakdown a US-style bank actually requires (domestic ACH/wire
 * needs the routing number; international wire needs SWIFT/BIC instead),
 * since the same account number pairs with a different second identifier
 * depending on which rail the sender uses. No other rail in use today pairs
 * a routing number with an optional SWIFT/BIC, so this generalizes safely:
 * every other currency/rail (IBAN+BIC, UK sort code, local bank fields, ...)
 * keeps a single "Bank details" grouping — its one identifier already fully
 * describes the account on its own.
 */
/**
 * Pulls the account's partner reference out of `otherRows` (anything that
 * isn't a bank-coordinate field) and shows it as "Mboka number" in its own
 * "Mboka transfer" section (white-labeled; the underlying partner is
 * Nuvion, app.nuvion.co, whose own account-details view this structure
 * matches). Everything else in `otherRows` (balance, fees, settlement
 * wallet/asset, …) is intentionally dropped here — this is the
 * account-details modal, which is for sending/receiving to this account,
 * not a balance or settlement view; those live on the account screen
 * behind the modal.
 */
function pushMbokaTransferSection(
  sections: DepositAccountDetailSection[],
  otherRows: DepositAccountDetailRow[],
): void {
  const mbokaRows = otherRows.filter((r) => /^mboka/i.test(r.label));
  if (mbokaRows.length) sections.push({ title: "Mboka transfer", rows: mbokaRows });
}

export function buildDepositAccountDetailSections(
  account: DepositAccount,
): DepositAccountDetailSection[] {
  const rows = buildDepositAccountDetailRows(account);
  const bankRows = rows.filter((r) => BANK_ROW_LABEL_RE.test(r.label));
  const otherRows = rows.filter((r) => !BANK_ROW_LABEL_RE.test(r.label));
  const sections: DepositAccountDetailSection[] = [];

  const domesticGroup =
    account.domestic && typeof account.domestic === "object" ? account.domestic : null;
  const internationalGroup =
    account.international && typeof account.international === "object"
      ? account.international
      : null;
  if (domesticGroup && internationalGroup) {
    const currency = account.currency || "";
    const includeInternational = !isDomesticDepositOnly(account);
    sections.push({
      title: "Domestic transfer",
      rows: depositRowsFromRailGroup(domesticGroup, currency, {
        skipBankIdentity: includeInternational,
      }),
    });
    if (includeInternational) {
      sections.push({
        title: "International wire",
        rows: depositRowsFromRailGroup(internationalGroup, currency, { skipBankIdentity: true }),
      });
      const bankName =
        nonEmpty((domesticGroup as Record<string, unknown>).bank_name as string | undefined) ||
        nonEmpty((internationalGroup as Record<string, unknown>).bank_name as string | undefined);
      const bankAddress =
        formatBankAddress((domesticGroup as Record<string, unknown>).bank_address as Record<string, unknown> | null) ||
        formatBankAddress((internationalGroup as Record<string, unknown>).bank_address as Record<string, unknown> | null);
      pushBankIdentitySection(sections, bankName, bankAddress);
    }
    pushMbokaTransferSection(sections, otherRows);
    return sections;
  }

  const flatDomestic = buildFlatDomesticRailSections(account, otherRows);
  if (flatDomestic) return flatDomestic;

  const iban = nonEmpty(account.iban);
  const bic = nonEmpty(account.bic);
  const routingNumber = nonEmpty(account.routing_number);
  const bankName = nonEmpty(account.bank_name);
  const bankAddress = formatBankAddress(account.bank_address);
  // Non-USD/EUR rails (GBP, SEK, …) arrive with the identifier under
  // `account_number` rather than `iban` — the backend only aliases
  // `account_number` into `iban` for the two legacy USD/EUR rails. Without
  // this, every other IBAN-shaped currency fell straight through to the flat
  // "Bank details" fallback below and never got a Domestic/International
  // split at all.
  const localIdentifier = iban || nonEmpty(account.account_number);

  if (iban && routingNumber) {
    const domestic: DepositAccountDetailRow[] = [
      { label: "Account number", value: iban, copyValue: iban },
      { label: "Routing number", value: routingNumber, copyValue: routingNumber },
    ];
    if (!bic) {
      // No international rail to dedupe against — keep the bank identity
      // inline on the one section that exists.
      if (bankName) domestic.push({ label: "Bank", value: bankName, copyValue: bankName });
      if (bankAddress) {
        domestic.push({ label: "Bank address", value: bankAddress, copyValue: bankAddress });
      }
    }
    sections.push({ title: "Domestic transfer (ACH/wire)", rows: domestic });
    if (bic) {
      const international: DepositAccountDetailRow[] = [
        { label: "Account number", value: iban, copyValue: iban },
        { label: "SWIFT/BIC", value: bic, copyValue: bic },
      ];
      sections.push({ title: "International wire", rows: international });
      pushBankIdentitySection(sections, bankName, bankAddress);
    }
  } else if (localIdentifier && bic) {
    // IBAN-rail account with no US-style routing number (EUR, GBP, SEK, …) —
    // the same identifier doubles as both the domestic account number and
    // (alongside the BIC) the international wire identifier, matching
    // Nuvion's own domestic/international split for these accounts. Bank
    // name/address are identical either way, so they get their own section
    // instead of appearing twice.
    const domestic: DepositAccountDetailRow[] = [
      { label: "Account number", value: localIdentifier, copyValue: localIdentifier },
    ];
    sections.push({ title: "Domestic transfer", rows: domestic });

    // Only show a distinct "IBAN" row when the identifier is actually
    // IBAN-shaped — otherwise it would just repeat "Account number" above
    // under a label the value was never in the format of.
    const international: DepositAccountDetailRow[] = [{ label: "SWIFT/BIC", value: bic, copyValue: bic }];
    if (isIbanFormat(localIdentifier)) {
      international.push({ label: "IBAN", value: localIdentifier, copyValue: localIdentifier });
    } else {
      international.push({
        label: "Account number",
        value: localIdentifier,
        copyValue: localIdentifier,
      });
    }
    sections.push({ title: "International wire", rows: international });
    pushBankIdentitySection(sections, bankName, bankAddress);
  } else if (bankRows.length) {
    sections.push({ title: "Bank details", rows: bankRows });
  }

  pushMbokaTransferSection(sections, otherRows);
  return sections;
}

export function isClosedDepositStatus(status: string | null | undefined): boolean {
  return (status || "").trim().toLowerCase() === "closed";
}

/**
 * A create that comes back `closed` did not open anything. The list hides
 * closed rows, so treating that 201 as success makes the account vanish.
 */
export function assertDepositAccountOpened(account: DepositAccount): DepositAccount {
  if (!isClosedDepositStatus(account.status)) return account;
  const code = (account.currency || "account").trim().toUpperCase() || "account";
  throw new ApiRequestError(
    `The ${code} account is closed and couldn't be reopened.`,
    409,
  );
}

/** A deposit account can be closed once Nuvion has actually issued coordinates for it. */
export function isCloseableDepositAccount(
  account: Pick<DepositAccount, "id" | "entity_id" | "status">,
): boolean {
  return Boolean(account.id && account.entity_id) && !isClosedDepositStatus(account.status);
}

/** Active fiat deposit accounts for wallets list / fund flows. */
export function listedDepositAccounts(accounts: readonly DepositAccount[]): DepositAccount[] {
  return accounts.filter((account) => !isClosedDepositStatus(account.status));
}

export type CreateBankAccountInput = {
  currency: string;
  /**
   * Label the user typed. Sent as `account_name` and stored on the account.
   */
  accountName?: string;
  walletAddress?: string;
  /** Only sent when the chosen currency's descriptor declares a country —
   * most currencies map to exactly one country and don't need this. */
  countryCode?: string;
  /**
   * The business already holds this currency and wants another account.
   * Without it the backend returns the account already held. Needs a name.
   */
  additional?: boolean;
  /** Set once the user ticked the monthly fee box (see `feeConsentFields`). */
  feeConsent?: AccountFeeConsent | null;
};

/**
 * Build the create-account request body.
 *
 * `supportedCurrencies` defaults to the static USD/EUR constant; callers
 * with live eligibility data should pass the resolved list from
 * `supportedCurrenciesFromEligibility` instead.
 */
export function buildCreateBankAccountPayload(
  input: CreateBankAccountInput,
  supportedCurrencies: readonly string[] = SUPPORTED_IBAN_CURRENCIES,
) {
  const currency = input.currency.trim().toUpperCase();
  if (!currency) throw new Error("Choose a currency for the account.");
  if (!isCurrencySupported(currency, supportedCurrencies)) {
    throw new Error(`${currency} accounts aren't available yet.`);
  }
  const body: {
    currency: string;
    wallet_address?: string;
    country_code?: string;
    account_name?: string;
    additional?: boolean;
    fee_acknowledged?: true;
    fee_schedule_version?: string;
  } = {
    currency,
    ...feeConsentFields(input.feeConsent),
  };
  if (input.accountName?.trim()) body.account_name = input.accountName.trim();
  if (input.additional) {
    if (!body.account_name) throw new Error("Give the account a name.");
    body.additional = true;
  }
  if (input.walletAddress) body.wallet_address = input.walletAddress;
  if (input.countryCode) body.country_code = input.countryCode;
  return body;
}

/** Who a Mboka number belongs to, for confirming a transfer before it is sent. */
export type TransferRecipient = {
  /** Use as `destination_account_id` on the book-transfer preview. */
  account_id: string;
  currency: string;
  holder_name: string;
  /** True when the number is one of the caller's own accounts. */
  is_own: boolean;
};

export const depositAccountsApi = {
  /**
   * Find the Mboka account a number belongs to, in one currency. A wrong,
   * closed or other-currency number all come back as the same 404.
   */
  findRecipient: (mbokaNumber: string, currency: string) =>
    apiEnvelope<TransferRecipient>(
      "GET",
      `/v1/iban/accounts/recipient?mboka_number=${encodeURIComponent(
        mbokaNumber.replace(/\s+/g, ""),
      )}&currency=${encodeURIComponent(currency.trim().toUpperCase())}`,
    ),
  eligibility: () =>
    apiEnvelope<DepositAccountEligibility>(
      "GET",
      "/v1/iban/accounts/eligibility",
    ),
  list: () =>
    apiEnvelope<DepositAccountListResult>("GET", "/v1/iban/accounts"),
  create: async (input: CreateBankAccountInput, supportedCurrencies?: readonly string[]) =>
    assertDepositAccountOpened(
      await apiEnvelope<DepositAccount>(
        "POST",
        "/v1/iban/accounts",
        buildCreateBankAccountPayload(input, supportedCurrencies),
      ),
    ),
  /**
   * Generate the bank details of a pending account. The banking provider
   * charges for this, so call it only from an explicit user action. Returns
   * the account: `active` once the details exist, else still `pending`.
   */
  requestBankDetails: (accountId: string) =>
    apiEnvelope<DepositAccount>(
      "POST",
      `/v1/iban/accounts/${encodeURIComponent(accountId)}/bank-details`,
    ),
  /**
   * On-demand sync: queries Nuvion live and reconciles Mboka's/the
   * aggregator's stored copy if stale, returning the refreshed account.
   * Endpoint doesn't exist yet — this is the frontend contract for it.
   */
  sync: (accountId: string) =>
    apiEnvelope<DepositAccount>(
      "POST",
      `/v1/iban/accounts/${encodeURIComponent(accountId)}/sync`,
    ),
};
