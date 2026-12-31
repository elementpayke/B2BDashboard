// Monthly account maintenance fees (`GET /v1/billing/account-fees`) and the
// fee consent sent when an account is opened.
//
// Contract: Mboka-Backend `docs/api/ACCOUNT_FEES.md`, `app/schema/billing.py`
// (`AccountFeeBillingOut`). Every response is validated here and fails closed:
// anything malformed throws, so the screen shows an error, never a made-up 0.

import { ApiRequestError } from "@/lib/apiClient";
import { mboka, type MbokaSchema } from "@/lib/api/mboka";

export type AccountFeeBillingWire = MbokaSchema<"AccountFeeBillingOut">;

/** `off` (default upstream), `dry_run` (preview, nothing taken) or `live`. */
export type BillingMode = "off" | "dry_run" | "live";

export type PeriodStatus = "all_charged" | "some_failed" | "past_due" | "not_collected" | "dry_run" | "pending" | "unknown";
export type LineStatus = "dry_run" | "pending" | "failed" | "past_due" | "charged" | "waived" | "expired" | "unknown";

export type CurrencyTotal = { currency: string; amount: string };

export type AccountFeeLine = {
  /** Id used by `/v1/iban/accounts`; null when Mboka doesn't know the account. */
  accountId: string | null;
  accountName: string;
  currency: string;
  monthlyFee: string;
  amount: string;
  daysBillable: number;
  daysInPeriod: number;
};

export type AccountFeeHistoryLine = AccountFeeLine & {
  status: LineStatus;
  /** Backend's plain label (Preview, Due, Couldn't take, Overdue, Paid, Waived, Not collected), if sent. */
  statusLabel: string | null;
  mode: "dry_run" | "live" | null;
  dueOn: string | null;
  chargedAt: string | null;
};

export type AccountFeePeriod = {
  /** `YYYY-MM`. */
  period: string;
  status: PeriodStatus;
  totals: CurrencyTotal[];
  dueOn: string | null;
  lines: AccountFeeHistoryLine[];
};

export type AccountFeeBilling = {
  billingMode: BillingMode;
  /** False: fees aren't charged for this business yet; `current.lines` is empty. */
  billed: boolean;
  current: { period: string | null; lines: AccountFeeLine[]; totals: CurrencyTotal[] };
  history: AccountFeePeriod[];
  /** A fee is overdue: new accounts and cards are paused until it is paid. */
  pastDue: boolean;
  /** Next date an unpaid fee will be taken (`YYYY-MM-DD`). */
  dueOn: string | null;
};

// ---------------------------------------------------------------------------
// Normalizer (fail closed)
// ---------------------------------------------------------------------------

const MONEY_RE = /^-?\d+(\.\d+)?$/;
const CURRENCY_RE = /^[A-Z0-9]{2,12}$/;
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;

const MODES = new Set<BillingMode>(["off", "dry_run", "live"]);
const PERIOD_STATUSES = new Set<PeriodStatus>(["all_charged", "some_failed", "past_due", "not_collected", "dry_run", "pending"]);
const LINE_STATUSES = new Set<LineStatus>(["dry_run", "pending", "failed", "past_due", "charged", "waived", "expired"]);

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

function count(raw: unknown, what: string): number {
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0) malformed(what);
  return raw;
}

function optionalText(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function optionalDate(raw: unknown): string | null {
  const text = optionalText(raw);
  return text && DATE_RE.test(text) ? text : null;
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
  const daysBillable = count(r.days_billable, "days billed");
  const daysInPeriod = count(r.days_in_period, "days in month");
  if (daysBillable > daysInPeriod) malformed("days billed");
  return {
    accountId: r.account_id === null || r.account_id === undefined ? null : optionalText(String(r.account_id)),
    // Backend falls back to "<CCY> account"; do the same rather than show a blank row.
    accountName: optionalText(r.account_name) ?? `${ccy} account`,
    currency: ccy,
    monthlyFee: money(r.monthly_fee, "monthly fee"),
    amount: money(r.amount, "line amount"),
    daysBillable,
    daysInPeriod,
  };
}

function historyLine(raw: unknown): AccountFeeHistoryLine {
  const r = record(raw, "history line");
  const status = typeof r.status === "string" ? (r.status.trim().toLowerCase() as LineStatus) : "unknown";
  const mode = r.mode === "dry_run" || r.mode === "live" ? r.mode : null;
  return {
    ...line(r),
    status: LINE_STATUSES.has(status) ? status : "unknown",
    statusLabel: optionalText(r.status_label)?.slice(0, 40) ?? null,
    mode,
    dueOn: optionalDate(r.due_on),
    chargedAt: optionalText(r.charged_at),
  };
}

function period(raw: unknown): AccountFeePeriod {
  const r = record(raw, "month");
  const p = typeof r.period === "string" ? r.period.trim() : "";
  if (!PERIOD_RE.test(p)) malformed("month");
  const status = typeof r.status === "string" ? (r.status.trim().toLowerCase() as PeriodStatus) : "unknown";
  return {
    period: p,
    status: PERIOD_STATUSES.has(status) ? status : "unknown",
    totals: totals(r.totals, "month totals"),
    dueOn: optionalDate(r.due_on),
    lines: list(r.lines, "month lines").map(historyLine),
  };
}

/**
 * Validate `GET /v1/billing/account-fees` data. Throws `ApiRequestError` on
 * anything we can't show truthfully: an unknown billing mode, a missing
 * total, a non-numeric amount. Unknown line/month statuses are kept as
 * `unknown` (shown as such) so a new backend status doesn't blank the page.
 */
export function normalizeAccountFeeBilling(raw: unknown): AccountFeeBilling {
  const r = record(raw, "response");
  const mode = typeof r.billing_mode === "string" ? (r.billing_mode.trim().toLowerCase() as BillingMode) : null;
  if (!mode || !MODES.has(mode)) malformed("billing mode");
  if (typeof r.past_due !== "boolean") malformed("past due");
  if (typeof r.billed !== "boolean") malformed("billed");
  const current = record(r.current, "this month");
  const currentPeriod = optionalText(current.period);
  if (currentPeriod !== null && !PERIOD_RE.test(currentPeriod)) malformed("this month");
  return {
    billingMode: mode,
    billed: r.billed,
    current: {
      period: currentPeriod,
      lines: list(current.lines, "this month's lines").map(line),
      totals: totals(current.totals, "this month's totals"),
    },
    history: list(r.history, "history").map(period),
    pastDue: r.past_due,
    dueOn: optionalDate(r.due_on),
  };
}

export const ACCOUNT_FEE_MONTHS = 6;

export const accountFeesApi = {
  /** `months` past months of history (1–24). */
  get: async (months: number = ACCOUNT_FEE_MONTHS): Promise<AccountFeeBilling> =>
    normalizeAccountFeeBilling(
      await mboka.get("/v1/billing/account-fees", { query: { months: Math.min(24, Math.max(1, Math.round(months))) } }),
    ),
};

// ---------------------------------------------------------------------------
// Errors from opening accounts / cards
// ---------------------------------------------------------------------------

export const ACCOUNT_FEES_PAST_DUE = "account_fees_past_due";
export const ACCOUNT_FEE_ACK_REQUIRED = "account_fee_ack_required";

export const ACCOUNT_FEE_ACK_NOT_ALLOWED = "account_fee_ack_not_allowed";

export type AccountFeeErrorCode =
  | typeof ACCOUNT_FEES_PAST_DUE
  | typeof ACCOUNT_FEE_ACK_REQUIRED
  | typeof ACCOUNT_FEE_ACK_NOT_ALLOWED;

function errorDataCode(err: ApiRequestError): string | null {
  const data = err.data;
  if (!data || typeof data !== "object") return null;
  const code = (data as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

/**
 * `409 account_fees_past_due` / `422 account_fee_ack_required` /
 * `403 account_fee_ack_not_allowed` from opening an account (`data.code`), else null.
 */
export function accountFeeErrorCode(err: unknown): AccountFeeErrorCode | null {
  if (!(err instanceof ApiRequestError)) return null;
  const code = errorDataCode(err);
  if (code === ACCOUNT_FEES_PAST_DUE && err.status === 409) return ACCOUNT_FEES_PAST_DUE;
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

export const ACCOUNT_FEES_PAST_DUE_MESSAGE = "You have an unpaid account fee. Pay it to open new accounts.";
export const ACCOUNT_FEE_ACK_REQUIRED_MESSAGE = "This account has a monthly fee. Tick the box to accept it, then create the account.";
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

export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger";

const PERIOD_VIEW: Record<PeriodStatus, { label: string; tone: BadgeTone }> = {
  all_charged: { label: "Paid", tone: "success" },
  some_failed: { label: "Some not taken", tone: "danger" },
  past_due: { label: "Past due", tone: "danger" },
  dry_run: { label: "Preview", tone: "neutral" },
  pending: { label: "Not taken yet", tone: "warning" },
  not_collected: { label: "Not collected", tone: "neutral" },
  unknown: { label: "Status unknown", tone: "neutral" },
};

const LINE_VIEW: Record<LineStatus, { label: string; tone: BadgeTone }> = {
  charged: { label: "Paid", tone: "success" },
  waived: { label: "Waived", tone: "neutral" },
  pending: { label: "Not taken yet", tone: "warning" },
  failed: { label: "Couldn't take", tone: "danger" },
  past_due: { label: "Past due", tone: "danger" },
  dry_run: { label: "Preview", tone: "neutral" },
  expired: { label: "Not collected", tone: "neutral" },
  unknown: { label: "Status unknown", tone: "neutral" },
};

export const periodStatusView = (s: PeriodStatus) => PERIOD_VIEW[s];
/** Tone from our map; label from the backend's `status_label` when it sent one. */
export const lineStatusView = (s: LineStatus, backendLabel?: string | null) => ({
  ...LINE_VIEW[s],
  ...(backendLabel ? { label: backendLabel } : {}),
});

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

/** `2026-12-05` → `5 December 2026` (no time zone shift). */
export function dateLabel(iso: string | null): string | null {
  if (!iso || !DATE_RE.test(iso)) return null;
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day} ${MONTHS[month - 1]} ${iso.slice(0, 4)}`;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/**
 * Day of the month fees are taken, from the API's own dates (next due date,
 * else the newest month's), e.g. "5th". Null when the API gave none.
 */
export function feeDayOfMonth(billing: Pick<AccountFeeBilling, "dueOn" | "history">): string | null {
  const iso = billing.dueOn ?? billing.history.find((h) => h.dueOn)?.dueOn ?? null;
  if (!iso || !DATE_RE.test(iso)) return null;
  const day = Number(iso.slice(8, 10));
  return day >= 1 && day <= 31 ? ordinal(day) : null;
}
