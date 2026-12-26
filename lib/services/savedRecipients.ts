/**
 * Saved recipients (beneficiaries) for the Send money "Pay again" list.
 *
 * Shared types + helpers. Persistence is Mboka's `/v1/recipients` API (one
 * row here per saved route); client: `lib/clients/savedRecipientsApi.ts`.
 * See `docs/saved-recipients.md`.
 */

export type RailType = "bank" | "mobile" | "crypto";

export const RAIL_TYPES: readonly RailType[] = ["bank", "mobile", "crypto"] as const;

export type SavedRecipient = {
  /** Unique per row: the saved route id (one recipient can have several). */
  id: string;
  /** Legacy dashboard store only; Mboka scopes recipients server-side. */
  businessId?: number;
  /** Mboka recipient id (`rcp_…`) — shared by all of one person's routes. */
  recipientId?: string;
  /** Mboka route id (`rte_…`). */
  routeId?: string;
  /** Mboka send destination (`dst_ke_mobile_money_m_pesa` …). */
  destinationId?: string;
  /** Display name / nickname (maps from send form recipient name). */
  label: string;
  /**
   * Bank account, MoMo phone, or crypto wallet address. In list rows this is
   * the masked value (`•••• 7890`); `revealSavedRecipient` fills the full one.
   */
  accountNumber: string;
  railType: RailType;
  countryCode?: string | null;
  currency?: string | null;
  /** Momo/bank provider id or label from the catalog/send form. */
  provider?: string | null;
  /** Crypto rail only — e.g. Base, Polygon, Stellar. */
  network?: string | null;
  /** Rail fields (SWIFT/BIC, sort code, ID type …); never an ID number. */
  details?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
};

export type SavedRecipientCreate = {
  label: string;
  accountNumber: string;
  railType: RailType;
  countryCode?: string | null;
  currency?: string | null;
  provider?: string | null;
  network?: string | null;
  details?: Record<string, string>;
};

/**
 * Rail details a saved recipient may keep. Anything else is dropped, so ID
 * numbers and other personal data are never written to the address book.
 */
export const SAVEABLE_DETAIL_KEYS: ReadonlySet<string> = new Set([
  "routing_number",
  "bank_name",
  "swift_bic",
  "iban",
  "account_type",
  "country",
  "bank_code",
  "bank_institution_number",
  "transit_number",
  "sort_code",
  "beneficiary_email",
  "beneficiary_address_line_1",
  "beneficiary_city",
  "beneficiary_postal_code",
  "identification_type",
  "identification_issuing_country",
]);

export type SavedRecipientList = {
  items: SavedRecipient[];
  total: number;
};

/** Fields the Send form needs when the user picks a saved row. */
export type SendFormRecipientFields = {
  recipientName: string;
  recipient: string;
  railType: RailType;
  countryCode: string | null;
  currency: string | null;
  provider: string | null;
  network: string | null;
  details?: Record<string, string>;
};

export const SAVED_RECIPIENT_LIMITS = {
  maxPerBusiness: 100,
  labelMax: 120,
  accountNumberMax: 256,
  optionalMax: 64,
  detailMax: 128,
} as const;

export type SavedRecipientValidationError = {
  ok: false;
  message: string;
  field?: string;
};

export type SavedRecipientValidationOk = {
  ok: true;
  value: SavedRecipientCreate;
};

export type SavedRecipientValidationResult =
  | SavedRecipientValidationOk
  | SavedRecipientValidationError;

export function isRailType(value: unknown): value is RailType {
  return typeof value === "string" && (RAIL_TYPES as readonly string[]).includes(value);
}

function trimToNull(value: unknown, max: number): string | null | { error: string } {
  if (value == null) return null;
  if (typeof value !== "string") return { error: "must be a string" };
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) return { error: `must be ≤ ${max} characters` };
  return trimmed;
}

/**
 * Pure validation + normalisation of a saved-recipient body (kept for tests;
 * the app now saves through Mboka `/v1/recipients`, which validates server-side).
 * Safe to call from route handlers and unit tests.
 */
export function parseCreateSavedRecipientInput(
  body: unknown,
): SavedRecipientValidationResult {
  if (body == null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: "Request body must be a JSON object" };
  }

  const raw = body as Record<string, unknown>;

  // Accept UI aliases: name→label, account→accountNumber, rail→railType.
  const labelRaw = raw.label ?? raw.name;
  if (typeof labelRaw !== "string") {
    return { ok: false, message: "label is required", field: "label" };
  }
  const label = labelRaw.trim();
  if (!label) {
    return { ok: false, message: "label is required", field: "label" };
  }
  if (label.length > SAVED_RECIPIENT_LIMITS.labelMax) {
    return {
      ok: false,
      message: `label must be ≤ ${SAVED_RECIPIENT_LIMITS.labelMax} characters`,
      field: "label",
    };
  }

  const accountRaw = raw.accountNumber ?? raw.account;
  if (typeof accountRaw !== "string") {
    return { ok: false, message: "accountNumber is required", field: "accountNumber" };
  }
  const accountNumber = accountRaw.trim();
  if (!accountNumber) {
    return { ok: false, message: "accountNumber is required", field: "accountNumber" };
  }
  if (accountNumber.length > SAVED_RECIPIENT_LIMITS.accountNumberMax) {
    return {
      ok: false,
      message: `accountNumber must be ≤ ${SAVED_RECIPIENT_LIMITS.accountNumberMax} characters`,
      field: "accountNumber",
    };
  }

  const railRaw = raw.railType ?? raw.rail;
  if (!isRailType(railRaw)) {
    return {
      ok: false,
      message: `railType must be one of: ${RAIL_TYPES.join(", ")}`,
      field: "railType",
    };
  }

  const countryCodeRaw = trimToNull(raw.countryCode, SAVED_RECIPIENT_LIMITS.optionalMax);
  if (typeof countryCodeRaw === "object" && countryCodeRaw !== null) {
    return { ok: false, message: `countryCode ${countryCodeRaw.error}`, field: "countryCode" };
  }

  const currencyRaw = trimToNull(raw.currency, SAVED_RECIPIENT_LIMITS.optionalMax);
  if (typeof currencyRaw === "object" && currencyRaw !== null) {
    return { ok: false, message: `currency ${currencyRaw.error}`, field: "currency" };
  }

  const providerRaw = trimToNull(raw.provider, SAVED_RECIPIENT_LIMITS.optionalMax);
  if (typeof providerRaw === "object" && providerRaw !== null) {
    return { ok: false, message: `provider ${providerRaw.error}`, field: "provider" };
  }

  const networkRaw = trimToNull(raw.network, SAVED_RECIPIENT_LIMITS.optionalMax);
  if (typeof networkRaw === "object" && networkRaw !== null) {
    return { ok: false, message: `network ${networkRaw.error}`, field: "network" };
  }

  const countryCode = countryCodeRaw as string | null;
  const currency = currencyRaw as string | null;
  const provider = providerRaw as string | null;
  const network = networkRaw as string | null;
  const railType: RailType = railRaw;

  if (railType === "crypto" && !network) {
    return {
      ok: false,
      message: "network is required when railType is crypto",
      field: "network",
    };
  }

  const details = parseDetails(raw.details);
  if (typeof details === "string") {
    return { ok: false, message: details, field: "details" };
  }

  const value: SavedRecipientCreate = {
    label,
    accountNumber,
    railType,
    countryCode: countryCode ? countryCode.toUpperCase() : null,
    currency: currency ? currency.toUpperCase() : null,
    provider,
    network,
  };
  if (details) value.details = details;
  return { ok: true, value };
}

/** Allowed, trimmed rail details; null when none; an error message when malformed. */
function parseDetails(raw: unknown): Record<string, string> | null | string {
  if (raw == null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return "details must be an object";
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!SAVEABLE_DETAIL_KEYS.has(key)) continue;
    if (typeof value !== "string") return `details.${key} must be a string`;
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (trimmed.length > SAVED_RECIPIENT_LIMITS.detailMax) {
      return `details.${key} must be ≤ ${SAVED_RECIPIENT_LIMITS.detailMax} characters`;
    }
    out[key] = trimmed;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Map a saved row onto the Send modal form field names. */
export function toSendFormFields(recipient: SavedRecipient): SendFormRecipientFields {
  const fields: SendFormRecipientFields = {
    recipientName: recipient.label,
    recipient: recipient.accountNumber,
    railType: recipient.railType,
    countryCode: recipient.countryCode ?? null,
    currency: recipient.currency ?? null,
    provider: recipient.provider ?? null,
    network: recipient.network ?? null,
  };
  if (recipient.details) fields.details = { ...recipient.details };
  return fields;
}

/** Short one-line summary for picker rows (e.g. "Jane · Mobile money · •••5678"). */
export function formatSavedRecipientSummary(recipient: SavedRecipient): string {
  const via =
    recipient.railType === "crypto"
      ? recipient.network ?? "crypto"
      : recipient.railType === "mobile"
        ? "Mobile money"
        : recipient.railType === "bank"
          ? "Bank transfer"
          : "Local transfer";
  const acct = recipient.accountNumber.trim();
  const masked =
    acct.length <= 4 ? acct : `•••${acct.slice(-4)}`;
  return `${recipient.label} · ${via} · ${masked}`;
}
