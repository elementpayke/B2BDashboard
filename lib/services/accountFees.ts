// Monthly account maintenance fees (`GET /v1/billing/account-fees`) and the
// fee consent sent when an account is opened.
//
// Contract: Mboka-Backend `docs/api/ACCOUNT_FEES.md`, `app/schema/billing.py`
// (`AccountFeeBillingOut`). Every response is validated here and fails closed:
// anything malformed throws, so the screen shows an error, never a made-up 0.

import { ApiRequestError } from "@/lib/apiClient";
import { mboka, type MbokaSchema } from "@/lib/api/mboka";

export type AccountFeeBillingWire = MbokaSchema<"AccountFeeBillingOut">;

export type CurrencyTotal = { currency: string; amount: string };

export type AccountFeeLine = {
  /** Id used by `/v1/iban/accounts`; null when Mboka doesn't know the account. */
  accountId: string | null;
  accountName: string;
  currency: string;
  monthlyFee: string;
  /** This month's fee for the account (the full monthly fee, not prorated). */
  amount: string;
};

/**
 * The monthly maintenance fee is charged to each account by our banking
 * partner, not by us: there is nothing to collect, retry, waive or fall
 * behind on, so only this month's per-account fees are shown.
 */
export type AccountFeeBilling = {
  current: { period: string | null; lines: AccountFeeLine[]; totals: CurrencyTotal[] };
};

// ---------------------------------------------------------------------------
// Normalizer (fail closed)
// ---------------------------------------------------------------------------

const MONEY_RE = /^-?\d+(\.\d+)?$/;
const CURRENCY_RE = /^[A-Z0-9]{2,12}$/;
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function malformed(what: string): never {
  throw new ApiRequestError(`Account fees came back incomplete (${what}). Try again.`, 502);
}

function record(raw: unknown, what: string): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) malformed(what);
  return raw as Record<string, unknown>;
}

function list(raw: unknown, what: string): unknown[] {
  if (!Array.isArray(raw)) malformed(what);
  return raw;
}

function money(raw: unknown, what: string): string {
  const text = typeof raw === "number" && Number.isFinite(raw) ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!MONEY_RE.test(text)) malformed(what);
  return text;
}

function currency(raw: unknown, what: string): string {
  const code = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (!CURRENCY_RE.test(code)) malformed(what);
  return code;
}

function optionalText(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function totals(raw: unknown, what: string): CurrencyTotal[] {
  const obj = record(raw, what);
  return Object.entries(obj)
    .map(([code, amount]) => ({ currency: currency(code, what), amount: money(amount, what) }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function line(raw: unknown): AccountFeeLine {
  const r = record(raw, "line");
  const ccy = currency(r.currency, "line currency");
  return {
    accountId: r.account_id === null || r.account_id === undefined ? null : optionalText(String(r.account_id)),
    // Backend falls back to "<CCY> account"; do the same rather than show a blank row.
    accountName: optionalText(r.account_name) ?? `${ccy} account`,
    currency: ccy,
    monthlyFee: money(r.monthly_fee, "monthly fee"),
    amount: money(r.amount, "line amount"),
  };
}

/**
 * Validate `GET /v1/billing/account-fees` data. Throws `ApiRequestError` on
 * anything we can't show truthfully (no current block, a missing total, a
 * non-numeric amount), so the screen shows an error, never a made-up 0.
 * Other fields the backend may still send (`billed`, `billing_mode`,
 * `history`, `charges`, `past_due`, day counts) are ignored: the fee is
 * charged by the banking partner and always applies.
 */
export function normalizeAccountFeeBilling(raw: unknown): AccountFeeBilling {
  const r = record(raw, "response");
  const current = record(r.current, "this month");
  const currentPeriod = optionalText(current.period);
  if (currentPeriod !== null && !PERIOD_RE.test(currentPeriod)) malformed("this month");
  return {
    current: {
      period: currentPeriod,
      lines: list(current.lines, "this month's lines").map(line),
      totals: totals(current.totals, "this month's totals"),
    },
  };
}

export const accountFeesApi = {
  get: async (): Promise<AccountFeeBilling> =>
    normalizeAccountFeeBilling(await mboka.get("/v1/billing/account-fees")),
};

// ---------------------------------------------------------------------------
// Errors from opening accounts / cards
// ---------------------------------------------------------------------------

export const ACCOUNT_FEE_ACK_REQUIRED = "account_fee_ack_required";

export const ACCOUNT_FEE_ACK_NOT_ALLOWED = "account_fee_ack_not_allowed";

export type AccountFeeErrorCode =
  | typeof ACCOUNT_FEE_ACK_REQUIRED
  | typeof ACCOUNT_FEE_ACK_NOT_ALLOWED;

function errorDataCode(err: ApiRequestError): string | null {
  const data = err.data;
  if (!data || typeof data !== "object") return null;
  const code = (data as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

/**
 * `422 account_fee_ack_required` / `403 account_fee_ack_not_allowed` from
 * opening an account (`data.code`), else null.
 */
export function accountFeeErrorCode(err: unknown): AccountFeeErrorCode | null {
  if (!(err instanceof ApiRequestError)) return null;
  const code = errorDataCode(err);
  if (code === ACCOUNT_FEE_ACK_REQUIRED && err.status === 422) return ACCOUNT_FEE_ACK_REQUIRED;
  if (code === ACCOUNT_FEE_ACK_NOT_ALLOWED && err.status === 403) return ACCOUNT_FEE_ACK_NOT_ALLOWED;
  return null;
}

/** How the Account fees screen treats a failed `GET /v1/billing/account-fees`. */
export type BillingErrorKind = "not_set_up" | "forbidden" | "unavailable";

/**
 * `404 account_fees_not_set_up` → not set up yet; `403` (with
 * `account_fees_forbidden`, or the plain `money:read` refusal) → no access;
 * anything else (502 `account_fees_unavailable`, any other 404, malformed
 * data, network) → unavailable.
 */
export function billingErrorKind(err: unknown): BillingErrorKind {
  if (!(err instanceof ApiRequestError)) return "unavailable";
  const code = errorDataCode(err);
  if (err.status === 404 && code === "account_fees_not_set_up") return "not_set_up";
  if (err.status === 403) return "forbidden";
  return "unavailable";
}

export const ACCOUNT_FEE_ACK_REQUIRED_MESSAGE = "This account has a monthly maintenance fee, charged by our banking partner. Tick the box to accept it, then create the account.";
/** Matches the backend rule: only roles with `money:write` can accept the fee. */
export const ACCOUNT_FEE_ACK_NOT_ALLOWED_MESSAGE =
  "Only a team member who can move money (admin, finance or operator) can accept this account's monthly fee. Ask one of them to open the account.";
export const ACCOUNT_FEE_UNKNOWN_MESSAGE = "We can't show this account's fee right now. Try again shortly.";

/** Consent sent with an account open once the user ticked the fee box. */
export type AccountFeeConsent = { feeAcknowledged: true; feeScheduleVersion: string | null };

/** `fee_acknowledged` / `fee_schedule_version` body fields, or nothing. */
export function feeConsentFields(consent: AccountFeeConsent | null | undefined): {
  fee_acknowledged?: true;
  fee_schedule_version?: string;
} {
  if (!consent?.feeAcknowledged) return {};
  const version = consent.feeScheduleVersion?.trim();
  // The backend caps it at 64; a cut-down version would name a schedule the
  // user never saw, so an over-long one is dropped, not truncated.
  return version && version.length <= 64
    ? { fee_acknowledged: true, fee_schedule_version: version }
    : { fee_acknowledged: true };
}

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** `2026-11` → `November 2026`. */
export function periodLabel(p: string | null): string {
  const m = p ? PERIOD_RE.exec(p) : null;
  if (!m || !p) return "This month";
  return `${MONTHS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
}
