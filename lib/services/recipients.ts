/**
 * Recipients: the people and businesses a business pays, each with one or
 * more payment methods ("routes" on the wire). Backed by Mboka's
 * `/v1/recipients` API; see docs/api-contract.md (Recipients).
 *
 * Everything the Recipients screen shows goes through here: typed calls,
 * normalizers that fail closed, error parsing (`data.error`), permissions,
 * and the per-country destination catalog used by "Add recipient".
 */
import { mboka, type MbokaSchema } from "@/lib/api/mboka";
import { ApiRequestError } from "@/lib/apiClient";
import { dialCodeForIso } from "@/lib/data/dialCodes";
import { countryName } from "@/lib/data/isoCountries";
import { toE164 } from "@/lib/services/orders";
import { mobileMoneyDisplayLabel } from "@/lib/services/mobileMoneyBrands";
import {
  recipientExtraFields,
  type SendDestination,
  type SendExtraField,
  type SendOptions,
} from "@/lib/services/unifiedSends";

export type Recipient = MbokaSchema<"RecipientOut">;
export type RecipientRoute = MbokaSchema<"RecipientRouteOut">;
export type RecipientDetail = MbokaSchema<"RecipientDetailOut">;
export type RecipientEvent = MbokaSchema<"RecipientEventOut">;
export type RecipientPayment = MbokaSchema<"RecipientActivityItem">;
export type AccountCheck = MbokaSchema<"AccountCheckOut">;
export type AccountCheckInput = MbokaSchema<"AccountCheckIn">;
export type RecipientCreateInput = MbokaSchema<"RecipientCreateIn">;
export type RecipientUpdateInput = MbokaSchema<"RecipientUpdateIn">;
export type MethodCreateInput = MbokaSchema<"MethodCreateIn">;
export type MethodUpdateInput = MbokaSchema<"MethodUpdateIn">;
export type MethodReplaceInput = MbokaSchema<"MethodReplaceIn">;
export type ImportResult = MbokaSchema<"RecipientImportOut">;
export type ImportRow = MbokaSchema<"ImportRowOut">;
export type RecipientType = Recipient["type"];
export type MethodType = NonNullable<RecipientRoute["method_type"]>;
export type BlockReason = MbokaSchema<"RecipientBlockIn">["reason"];
export type NameCheck = RecipientRoute["name_check"];
export type Money = MbokaSchema<"Money">;

// ---------------------------------------------------------------------------
// List + filters
// ---------------------------------------------------------------------------

export type RecipientFilter = "all" | "individual" | "business" | "blocked";

export const RECIPIENT_FILTERS: { value: RecipientFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "individual", label: "People" },
  { value: "business", label: "Businesses" },
  { value: "blocked", label: "Blocked" },
];

/** Totals for the filter chips. Null when the API didn't say (never a made-up 0). */
export type RecipientCounts = Record<RecipientFilter, number | null>;

export type RecipientList = { recipients: Recipient[]; counts: RecipientCounts };

export type RecipientListParams = {
  q?: string;
  status: "active" | "blocked" | "all";
  type?: RecipientType;
};

/** Query params for a filter chip + search box. "All" hides blocked recipients. */
export function listParams(filter: RecipientFilter, q: string): RecipientListParams {
  const params: RecipientListParams = { status: filter === "blocked" ? "blocked" : "active" };
  if (filter === "individual" || filter === "business") params.type = filter;
  const query = q.trim();
  if (query) params.q = query;
  return params;
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Fail closed: no `data` or no recipient array is an error, not an empty list. */
export function normalizeRecipientList(data: MbokaSchema<"RecipientListOut"> | null | undefined): RecipientList {
  if (!data || !Array.isArray(data.recipients)) {
    throw new ApiRequestError("Recipients came back empty. Try again in a moment.", 502);
  }
  const c = data.counts ?? {};
  return {
    recipients: data.recipients.map(normalizeRecipient),
    counts: {
      all: count(c.all),
      individual: count(c.individual),
      business: count(c.business),
      blocked: count(c.blocked),
    },
  };
}

/** Defaults the generated type allows to be missing on older backends. */
export function normalizeRecipient<T extends Recipient | RecipientDetail>(r: T): T {
  return {
    ...r,
    type: r.type === "business" ? "business" : "individual",
    status: r.status === "blocked" ? "blocked" : "active",
    routes: Array.isArray(r.routes) ? r.routes : [],
    send_count: typeof r.send_count === "number" ? r.send_count : 0,
  };
}

function required<T>(data: T | null | undefined, what: string): T {
  if (data === null || data === undefined) {
    throw new ApiRequestError(`${what} came back empty. Try again in a moment.`, 502);
  }
  return data;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

const rid = (recipientId: string) => ({ recipient_id: recipientId });

export const recipientsApi = {
  list: async (params: RecipientListParams): Promise<RecipientList> =>
    normalizeRecipientList(await mboka.get("/v1/recipients", { query: params })),
  get: async (recipientId: string): Promise<RecipientDetail> =>
    normalizeRecipient(required(await mboka.get("/v1/recipients/{recipient_id}", { path: rid(recipientId) }), "Recipient")),
  create: async (body: RecipientCreateInput): Promise<Recipient> =>
    normalizeRecipient(required(await mboka.post("/v1/recipients", { body }), "Recipient")),
  update: async (recipientId: string, body: RecipientUpdateInput): Promise<Recipient> =>
    normalizeRecipient(
      required(await mboka.patch("/v1/recipients/{recipient_id}", { path: rid(recipientId), body }), "Recipient"),
    ),
  remove: async (recipientId: string): Promise<void> => {
    await mboka.delete("/v1/recipients/{recipient_id}", { path: rid(recipientId) });
  },
  restore: async (recipientId: string): Promise<Recipient> =>
    normalizeRecipient(
      required(await mboka.post("/v1/recipients/{recipient_id}/restore", { path: rid(recipientId) }), "Recipient"),
    ),
  block: async (recipientId: string, body: { reason: BlockReason; note?: string | null }): Promise<Recipient> =>
    normalizeRecipient(
      required(await mboka.post("/v1/recipients/{recipient_id}/block", { path: rid(recipientId), body }), "Recipient"),
    ),
  unblock: async (recipientId: string, mfaCode?: string | null): Promise<Recipient> =>
    normalizeRecipient(
      required(
        await mboka.post("/v1/recipients/{recipient_id}/unblock", {
          path: rid(recipientId),
          body: mfaCode ? { mfa_code: mfaCode } : {},
        }),
        "Recipient",
      ),
    ),
  addMethod: async (recipientId: string, body: MethodCreateInput): Promise<Recipient> =>
    normalizeRecipient(
      required(await mboka.post("/v1/recipients/{recipient_id}/methods", { path: rid(recipientId), body }), "Recipient"),
    ),
  updateMethod: async (recipientId: string, methodId: string, body: MethodUpdateInput): Promise<Recipient> =>
    normalizeRecipient(
      required(
        await mboka.patch("/v1/recipients/{recipient_id}/methods/{method_id}", {
          path: { recipient_id: recipientId, method_id: methodId },
          body,
        }),
        "Recipient",
      ),
    ),
  replaceMethod: async (recipientId: string, methodId: string, body: MethodReplaceInput): Promise<Recipient> =>
    normalizeRecipient(
      required(
        await mboka.post("/v1/recipients/{recipient_id}/methods/{method_id}/replace", {
          path: { recipient_id: recipientId, method_id: methodId },
          body,
        }),
        "Recipient",
      ),
    ),
  removeMethod: async (recipientId: string, methodId: string): Promise<Recipient> =>
    normalizeRecipient(
      required(
        await mboka.delete("/v1/recipients/{recipient_id}/methods/{method_id}", {
          path: { recipient_id: recipientId, method_id: methodId },
        }),
        "Recipient",
      ),
    ),
  history: async (recipientId: string): Promise<RecipientEvent[]> => {
    const data = required(await mboka.get("/v1/recipients/{recipient_id}/history", { path: rid(recipientId) }), "History");
    return Array.isArray(data.events) ? data.events : [];
  },
  activity: async (recipientId: string, limit = 5): Promise<RecipientPayment[]> => {
    const data = required(
      await mboka.get("/v1/recipients/{recipient_id}/activity", { path: rid(recipientId), query: { limit } }),
      "Payments",
    );
    return Array.isArray(data.items) ? data.items : [];
  },
  check: async (body: AccountCheckInput): Promise<AccountCheck> =>
    required(await mboka.post("/v1/recipients/check", { body }), "Account check"),
  importCsv: async (csv: string, dryRun: boolean): Promise<ImportResult> => {
    const data = required(await mboka.post("/v1/recipients/import", { body: { csv, dry_run: dryRun } }), "Import");
    return { ...data, rows: Array.isArray(data.rows) ? data.rows : [] };
  },
};

// ---------------------------------------------------------------------------
// Errors: `data.error = {code, message, field, limit}`
// ---------------------------------------------------------------------------

export type RecipientApiError = {
  code: string;
  message: string;
  field: string | null;
  limit: Record<string, unknown> | null;
  status: number;
};

export function recipientError(err: unknown): RecipientApiError | null {
  if (!(err instanceof ApiRequestError)) return null;
  const data = err.data;
  const error = data && typeof data === "object" ? (data as { error?: unknown }).error : null;
  if (!error || typeof error !== "object") return null;
  const e = error as Record<string, unknown>;
  if (typeof e.code !== "string" || typeof e.message !== "string") return null;
  return {
    code: e.code,
    message: e.message,
    field: typeof e.field === "string" ? e.field : null,
    limit: e.limit && typeof e.limit === "object" ? (e.limit as Record<string, unknown>) : null,
    status: err.status,
  };
}

/** The backend's own words when it sent any; never a raw status code. */
export function recipientErrorMessage(err: unknown, fallback: string): string {
  const detail = recipientError(err);
  if (detail) return detail.message;
  if (err instanceof ApiRequestError && err.status === 403) {
    return "Only an account owner can do this.";
  }
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

/** 403 asking for (or rejecting) a 2FA code. */
export function isMfaChallenge(err: unknown): boolean {
  const code = recipientError(err)?.code;
  return code === "mfa_required" || code === "mfa_invalid";
}

/** `account_already_saved` (409): which recipient already has this account. */
export function duplicateFromError(err: unknown): { recipientId: string; name: string; routeId: string | null } | null {
  const detail = recipientError(err);
  if (detail?.code !== "account_already_saved" || !detail.limit) return null;
  const { recipient_id, name, route_id } = detail.limit;
  if (typeof recipient_id !== "string" || typeof name !== "string") return null;
  return { recipientId: recipient_id, name, routeId: typeof route_id === "string" ? route_id : null };
}

/** Which form input an API error belongs to ("account", "name" …), or null for a form-level message. */
export function errorInput(field: string | null | undefined): string | null {
  if (!field) return null;
  const last = field.split(".").pop() ?? field;
  if (last === "recipient_id") return null;
  if (last.startsWith("details")) return field.split(".")[1] ?? null;
  return last;
}

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

export type RecipientPermissions = {
  /** Add recipients and payment methods (money:write). */
  canAdd: boolean;
  /** Edit, block, unblock, delete, rename, make default, replace, remove (owners only). */
  canManage: boolean;
  /** Open full account details to pay (money:write). */
  canSend: boolean;
};

const MONEY_WRITE = new Set(["admin", "finance", "operator"]);

/**
 * What the signed-in user may do. A personal (no business) session owns its
 * recipients. A business member needs `admin` to manage and a money role to
 * add. Unknown role (still loading) → nothing; the API enforces it anyway.
 */
export function recipientPermissions(input: { role: string | null | undefined; hasBusiness: boolean; known: boolean }): RecipientPermissions {
  if (!input.known) return { canAdd: false, canManage: false, canSend: false };
  if (!input.hasBusiness) return { canAdd: true, canManage: true, canSend: true };
  const role = (input.role ?? "").toLowerCase();
  const write = MONEY_WRITE.has(role);
  return { canAdd: write, canManage: role === "admin", canSend: write };
}

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

/** Same flag images the Send flow uses. Null when there is no country. */
export function flagUrl(iso: string | null | undefined): string | null {
  const code = String(iso ?? "").trim().toLowerCase();
  return /^[a-z]{2}$/.test(code) ? `https://flagcdn.com/w40/${code}.png` : null;
}

let regionNames: Intl.DisplayNames | null | undefined;

/** Short English country name ("United States", not the ISO long form). */
export function countryLabel(iso: string | null | undefined): string | null {
  const code = String(iso ?? "").trim().toUpperCase();
  if (!code) return null;
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(["en"], { type: "region" });
    } catch {
      regionNames = null;
    }
  }
  let short: string | undefined;
  try {
    short = regionNames?.of(code);
  } catch {
    short = undefined;
  }
  return (short && short !== code ? short : null) ?? countryName(code) ?? code;
}

export const METHOD_TYPE_LABELS: Record<MethodType, string> = {
  bank: "Bank account",
  mobile_money: "Mobile money",
  crypto: "Stablecoin wallet",
  mboka: "Mboka account",
  interac: "Interac",
};

export function methodTypeLabel(type: string | null | undefined): string {
  return METHOD_TYPE_LABELS[type as MethodType] ?? "Payment method";
}

/** Send destinations by id, for naming each saved method's provider. */
export function destinationIndex(options: SendOptions | null | undefined): Map<string, SendDestination> {
  return new Map((options?.destinations ?? []).map((d) => [d.id, d]));
}

/** "KCB Bank", "M-PESA", "USDT · Polygon": the provider, else the rail. */
export function routeTitle(route: RecipientRoute, destinations?: Map<string, SendDestination>): string {
  const d = destinations?.get(route.destination_id);
  if (d) {
    if (d.method === "mobile_money") return mobileMoneyDisplayLabel(d.name);
    if (d.method === "stablecoin") return d.network ? `${d.currency} · ${networkLabel(d.network)}` : d.name;
    return d.name;
  }
  if (route.method_type === "crypto" && route.currency) return route.currency;
  return methodTypeLabel(route.method_type);
}

function networkLabel(network: string): string {
  return network.charAt(0).toUpperCase() + network.slice(1);
}

/** "Kenya · KES", or just the currency for a wallet. */
export function routePlace(route: Pick<RecipientRoute, "country_code" | "currency">): string | null {
  const country = countryLabel(route.country_code);
  const parts = [country, route.currency?.toUpperCase()].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export function defaultRoute<R extends { is_default: boolean }>(routes: R[]): R | null {
  return routes.find((r) => r.is_default) ?? routes[0] ?? null;
}

/** The most recent payment across every method, or null when never paid. */
export function lastPayment(recipient: Pick<Recipient, "routes">): { amount: Money; at: string } | null {
  let best: { amount: Money; at: string } | null = null;
  for (const route of recipient.routes) {
    const sent = route.last_sent;
    if (!sent?.at) continue;
    if (!best || sent.at > best.at) best = sent;
  }
  return best;
}

export type NameCheckView = { tone: "success" | "warning" | "danger" | "neutral"; text: string; holder: string | null };

/**
 * What to say about the account holder's name. Only says "matches" when the
 * provider actually answered; until then it is a neutral line.
 */
export function nameCheckView(route: Pick<RecipientRoute, "name_check" | "holder_name">): NameCheckView {
  const holder = route.holder_name?.trim() || null;
  if (route.name_check === "match" && holder) return { tone: "success", text: "Name matches", holder };
  if (route.name_check === "close" && holder) return { tone: "warning", text: "Close match", holder };
  if (route.name_check === "mismatch") return { tone: "danger", text: "Name doesn’t match", holder };
  return { tone: "neutral", text: "Name can’t be checked for this account yet", holder: null };
}

export const BLOCK_REASONS: { value: BlockReason; label: string }[] = [
  { value: "suspected_fraud", label: "Suspected fraud" },
  { value: "paid_in_error", label: "Paid in error or wrong person" },
  { value: "no_longer_working_together", label: "No longer working together" },
  { value: "compliance", label: "Compliance request" },
  { value: "other", label: "Other" },
];

export function blockReasonLabel(reason: string | null | undefined): string {
  return BLOCK_REASONS.find((r) => r.value === reason)?.label ?? "No reason given";
}

const SOURCE_LABELS: Record<Recipient["source"], string> = {
  send: "Saved from Send",
  manual: "Added manually",
  import: "Imported",
  invoice: "From an invoice",
};

export function sourceLabel(source: string | null | undefined): string {
  return SOURCE_LABELS[source as Recipient["source"]] ?? "Saved";
}

/** "28 Dec 2026". Empty for a missing or unreadable date. */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

const EVENT_TEXT: Record<string, string> = {
  created: "Recipient added",
  updated: "Details changed",
  deleted: "Deleted",
  restored: "Restored",
  blocked: "Blocked",
  unblocked: "Unblocked",
  method_added: "Payment method added",
  method_renamed: "Payment method renamed",
  default_changed: "Default payment method changed",
  method_replaced: "Account details replaced",
  method_removed: "Payment method removed",
};

const FIELD_NAMES: Record<string, string> = {
  name: "name",
  type: "type",
  nickname: "nickname",
  email: "email",
  phone: "phone",
  country_code: "country",
  notes: "notes",
};

/** One history line: "Blocked · Suspected fraud", "Details changed · name, email". */
export function eventText(event: Pick<RecipientEvent, "action" | "changes">): string {
  const base = EVENT_TEXT[event.action] ?? event.action.replace(/_/g, " ");
  const changes = event.changes ?? {};
  if (event.action === "blocked" && typeof changes.reason === "string") {
    return `${base} · ${blockReasonLabel(changes.reason)}`;
  }
  if (event.action === "updated") {
    const fields = Object.keys(changes).map((k) => FIELD_NAMES[k] ?? k);
    return fields.length ? `${base} · ${fields.join(", ")}` : base;
  }
  if (event.action === "created" && typeof changes.source === "string") {
    return sourceLabel(changes.source);
  }
  if (event.action === "method_replaced" && typeof changes.from === "string" && typeof changes.to === "string") {
    return `${base} · ${changes.from} → ${changes.to}`;
  }
  if ((event.action === "method_added" || event.action === "method_removed") && typeof changes.account === "string") {
    return `${base} · ${changes.account}`;
  }
  return base;
}

/** Initials for an avatar: "Jane Wanjiku" → "JW". */
export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

/** Client-side match for the open drawer's search highlight and tests. */
export function matchesQuery(recipient: Recipient, q: string): boolean {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  const hay = [
    recipient.name,
    recipient.nickname,
    recipient.email,
    recipient.phone,
    ...recipient.routes.map((r) => r.account_masked),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(query);
}

// ---------------------------------------------------------------------------
// "How do you pay them?": live destinations grouped by method, then country
// ---------------------------------------------------------------------------

export type PayMethod = "bank" | "mobile_money" | "stablecoin" | "interac";

export const PAY_METHODS: { value: PayMethod; label: string; desc: string }[] = [
  { value: "bank", label: "Bank account", desc: "Local banks, ACH, wire and SWIFT" },
  { value: "mobile_money", label: "Mobile money", desc: "M-PESA, MTN MoMo, Airtel and more" },
  { value: "stablecoin", label: "Stablecoin wallet", desc: "USDC or USDT to a wallet address" },
  { value: "interac", label: "Interac", desc: "To an email in Canada, in CAD" },
];

export function liveDestinations(options: SendOptions | null | undefined): SendDestination[] {
  return (options?.destinations ?? []).filter((d) => d.status === "live");
}

/** Methods with at least one live destination, in display order. */
export function availablePayMethods(options: SendOptions | null | undefined): PayMethod[] {
  const methods = new Set(liveDestinations(options).map((d) => d.method));
  return PAY_METHODS.map((m) => m.value).filter((m) => methods.has(m));
}

export type DestinationGroup = {
  /** ISO country, or `intl-<currency>` for rails with no single country (SWIFT). */
  key: string;
  countryCode: string | null;
  label: string;
  currency: string;
  flagUrl: string | null;
  destinations: SendDestination[];
};

/** Country tiles for a method: each country with its live rails (banks, wallets …). */
export function destinationGroups(options: SendOptions | null | undefined, method: PayMethod): DestinationGroup[] {
  const groups = new Map<string, DestinationGroup>();
  for (const d of liveDestinations(options)) {
    if (d.method !== method) continue;
    const country = d.country ? d.country.toUpperCase() : null;
    const currency = d.currency.toUpperCase();
    const key = method === "stablecoin" ? `coin-${currency}` : country ?? `intl-${currency}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        countryCode: country,
        label: method === "stablecoin" ? currency : country ? (countryLabel(country) ?? country) : `International · ${currency}`,
        currency,
        flagUrl: method === "stablecoin" ? null : flagUrl(country),
        destinations: [],
      };
      groups.set(key, group);
    }
    group.destinations.push(d);
  }
  return [...groups.values()].sort((a, b) => {
    // Countries first, international rails after them.
    if (Boolean(a.countryCode) !== Boolean(b.countryCode)) return a.countryCode ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
}

export function destinationLabel(d: SendDestination): string {
  if (d.method === "mobile_money") return mobileMoneyDisplayLabel(d.name);
  if (d.method === "stablecoin" && d.network) return `${d.currency} on ${networkLabel(d.network)}`;
  return d.name;
}

/**
 * Extra fields a destination needs (routing number, sort code, SWIFT …).
 * ID numbers are never saved with a recipient, so they are not asked for here.
 */
export function destinationFields(d: SendDestination | null | undefined): SendExtraField[] {
  return recipientExtraFields(d).filter((f) => !f.secret);
}

export function accountFieldLabel(d: SendDestination | null | undefined): string {
  if (!d) return "Account number";
  const label = d.account_field?.label?.trim();
  if (label) return label;
  if (d.method === "mobile_money") return "Mobile money number";
  if (d.method === "stablecoin") return "Wallet address";
  if (d.method === "interac") return "Email";
  return "Account number";
}

/**
 * The account as it should be saved for this destination. Mobile money numbers
 * typed in national format ("0110 919 165") become E.164 ("+254110919165"), so
 * the same number is never saved twice in two shapes.
 */
export function accountForDestination(account: string, d: SendDestination | null | undefined): string {
  const trimmed = account.trim();
  if (!d || d.method !== "mobile_money") return trimmed;
  return toE164(trimmed, dialCodeForIso(d.country ?? null));
}

/** Readable account: "+254 110 919 165" for phones; other accounts as saved. */
export function formatAccount(account: string, methodType?: string | null, countryIso?: string | null): string {
  const clean = account.trim();
  const compact = clean.replace(/\s+/g, "");
  if (methodType !== "mobile_money" || !/^\+\d{7,15}$/.test(compact)) return clean;
  const dial = dialCodeForIso(countryIso ?? null);
  if (!dial || !compact.startsWith(`+${dial}`)) return compact;
  const rest = compact.slice(dial.length + 1);
  return `+${dial} ${rest.replace(/(\d{3})(?=\d)/g, "$1 ")}`;
}

const DETAIL_LABELS: Record<string, string> = {
  routing_number: "Routing number",
  bank_name: "Bank name",
  swift_bic: "SWIFT / BIC",
  iban: "IBAN",
  account_type: "Account type",
  country: "Bank country",
  bank_code: "Bank code",
  bank_institution_number: "Institution number",
  transit_number: "Transit number",
  sort_code: "Sort code",
  branch_code: "Branch code",
  beneficiary_email: "Email",
  beneficiary_address_line_1: "Street address",
  beneficiary_city: "City",
  beneficiary_postal_code: "Postal code",
};

/** Saved rail extras as label/value rows, in a stable order. ID numbers never reach here. */
export function detailLines(details: Record<string, string> | null | undefined): { key: string; label: string; value: string }[] {
  return Object.entries(details ?? {})
    .filter(([key, value]) => Boolean(value) && !key.startsWith("identification"))
    .map(([key, value]) => ({
      key,
      label: DETAIL_LABELS[key] ?? key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()),
      value: key === "account_type" ? value.charAt(0).toUpperCase() + value.slice(1) : value,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

// ---------------------------------------------------------------------------
// CSV import
// ---------------------------------------------------------------------------

export const IMPORT_TEMPLATE_CSV = [
  "name,type,email,phone,country_code,nickname,notes,destination_id,account,label,detail.routing_number,detail.account_type",
  "Jane Wanjiku,individual,jane@example.com,+254712345678,KE,Driver,,dst_ke_mobile_money_m_pesa,+254712345678,Personal,,",
  "Acme Logistics Ltd,business,accounts@acme.example,,US,,Supplier,dst_us_bank_ach,000123456789,Operations,021000021,checking",
].join("\n");

export const IMPORT_STATUS_VIEW: Record<ImportRow["status"], { label: string; tone: "success" | "warning" | "danger" | "neutral" | "brand" }> = {
  ok: { label: "Ready", tone: "brand" },
  created: { label: "Added", tone: "success" },
  added_method: { label: "Method added", tone: "success" },
  skipped: { label: "Skipped", tone: "warning" },
  error: { label: "Error", tone: "danger" },
};
