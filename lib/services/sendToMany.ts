/**
 * Send to many (bulk payouts v2): people, checks, previews and runs.
 *
 * Talks to the Mboka payout-batch endpoints (`/v1/payouts/batches/*` and
 * `/v1/entities/{e}/accounts/{a}/payout-batches/*`). Their v2 fields (source,
 * totals, per-row prices, receipts) are not in the generated spec yet, so
 * every response is normalized here and fails closed on a missing token/id.
 */
import { apiDownloadBlob, apiEnvelope } from "@/lib/apiClient";

// ---------------------------------------------------------------------------
// People (what the user is building)

export type Person = {
  id: string;
  name: string;
  /** Phone number or wallet address. */
  destination: string;
  country: string;
  /** Mobile money network (M-Pesa, MTN …) or wallet chain (Base, Polygon …). */
  network: string;
  amount: string;
  currency: string;
  reference: string;
};

let seq = 0;
export function emptyPerson(): Person {
  seq += 1;
  return { id: `p${Date.now().toString(36)}${seq}`, name: "", destination: "", country: "", network: "", amount: "", currency: "", reference: "" };
}

export type IssueKind = "destination" | "country" | "chain" | "phone" | "amount" | "currency" | "network";
export type Issue = { kind: IssueKind; message: string; suggestion?: string };

const STELLAR_RE = /^G[A-Z2-7]{55}$/;
const EVM_RE = /^0x[0-9a-fA-F]{40}$/;
const PHONE_RE = /^\+?[0-9 ()-]{6,}$/;

const DIAL: Array<[string, string, string, number, string]> = [
  // prefix, country, name, minimum digits incl. country code, local currency
  ["254", "KE", "Kenya", 12, "KES"],
  ["256", "UG", "Uganda", 12, "UGX"],
  ["255", "TZ", "Tanzania", 12, "TZS"],
  ["250", "RW", "Rwanda", 12, "RWF"],
  ["233", "GH", "Ghana", 12, "GHS"],
  ["234", "NG", "Nigeria", 13, "NGN"],
  ["237", "CM", "Cameroon", 12, "XAF"],
  ["221", "SN", "Senegal", 12, "XOF"],
  ["225", "CI", "Côte d’Ivoire", 13, "XOF"],
  ["260", "ZM", "Zambia", 12, "ZMW"],
  ["265", "MW", "Malawi", 12, "MWK"],
  ["27", "ZA", "South Africa", 11, "ZAR"],
];

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

export function countryFromPhone(phone: string): string | null {
  const raw = (phone || "").trim();
  if (!raw.startsWith("+")) return null;
  const d = digits(raw);
  const hit = DIAL.find(([prefix]) => d.startsWith(prefix));
  return hit ? hit[1] : null;
}

function countryName(code: string): string {
  return DIAL.find(([, c]) => c === code)?.[2] ?? code;
}

export function destinationKind(destination: string): "stellar" | "evm" | "phone" | "unknown" {
  const value = (destination || "").trim();
  if (STELLAR_RE.test(value)) return "stellar";
  if (EVM_RE.test(value)) return "evm";
  if (PHONE_RE.test(value)) return "phone";
  return "unknown";
}

/** Chains a 0x wallet can be paid on. */
export const WALLET_CHAINS = ["Base", "Polygon", "Ethereum"] as const;
const CHAINS = new Set(WALLET_CHAINS.map((c) => c.toLowerCase()));

/** Countries people can be paid in by phone, with their local currency. */
export function payoutCountries(): Array<{ code: string; name: string; currency: string }> {
  return DIAL.map(([, code, name, , currency]) => ({ code, name, currency }));
}

/** Common mobile money networks per country — quick picks only; Mboka matches the name against its live catalog. */
const MOBILE_NETWORKS: Record<string, string[]> = {
  KE: ["M-Pesa", "Airtel Money"],
  UG: ["MTN", "Airtel Money"],
  TZ: ["M-Pesa", "Airtel Money", "Tigo Pesa"],
  RW: ["MTN", "Airtel Money"],
  GH: ["MTN", "Telecel", "AirtelTigo"],
  ZM: ["MTN", "Airtel Money"],
  MW: ["Airtel Money", "TNM Mpamba"],
  CM: ["MTN", "Orange Money"],
  SN: ["Orange Money", "Wave", "Free Money"],
  CI: ["Orange Money", "MTN", "Moov Money", "Wave"],
};

export function mobileNetworksFor(country: string): string[] {
  return MOBILE_NETWORKS[(country || "").trim().toUpperCase()] ?? [];
}

/** Network or chain choices that fit this person's destination and country. */
export function networkOptionsFor(p: Pick<Person, "destination" | "country">): string[] {
  const kind = destinationKind(p.destination);
  if (kind === "evm") return [...WALLET_CHAINS];
  if (kind === "stellar") return ["Stellar"];
  const country = (p.country || countryFromPhone(p.destination) || "").trim().toUpperCase();
  const mobile = country ? mobileNetworksFor(country) : Array.from(new Set(Object.values(MOBILE_NETWORKS).flat()));
  return kind === "phone" ? mobile : [...mobile, ...WALLET_CHAINS];
}

/**
 * Currency choices: the person's local currency first, then `extra` (e.g.
 * the funding accounts' currencies), then every payout country's currency.
 */
export function currencyOptionsFor(p: Pick<Person, "destination" | "country">, extra: readonly string[] = []): string[] {
  const country = (p.country || countryFromPhone(p.destination) || "").trim().toUpperCase();
  const local = DIAL.find(([, c]) => c === country)?.[4];
  const all = [local, ...extra.map((c) => c.toUpperCase()), ...DIAL.map(([, , , , c]) => c)].filter((c): c is string => Boolean(c));
  return Array.from(new Set(all));
}

/** Nothing typed yet: no name, destination or amount. */
export function isBlankPerson(p: Person): boolean {
  return !(p.name || "").trim() && !(p.destination || "").trim() && !(p.amount || "").trim();
}

/** What a person needs fixed before they can be paid. Empty means ready. */
export function checkPerson(p: Person): Issue[] {
  const issues: Issue[] = [];
  const kind = destinationKind(p.destination);
  if (kind === "unknown") {
    issues.push({ kind: "destination", message: "Add a phone number or a wallet address." });
  } else if (kind === "evm") {
    if (!CHAINS.has((p.network || "").trim().toLowerCase())) {
      issues.push({ kind: "chain", message: "Which chain is this 0x wallet on?" });
    }
  } else if (kind === "phone") {
    const country = (p.country || "").trim().toUpperCase();
    if (!country) {
      const suggestion = countryFromPhone(p.destination);
      issues.push({
        kind: "country",
        message: suggestion
          ? `Which country? ${p.destination.trim().slice(0, 4)} looks like ${countryName(suggestion)}.`
          : "Which country is this phone number in?",
        suggestion: suggestion ?? undefined,
      });
    }
    if (!(p.network || "").trim()) {
      issues.push({ kind: "network", message: "Which mobile money network is this number on?" });
    }
    const meta = DIAL.find(([, c]) => c === (country || countryFromPhone(p.destination)));
    const d = digits(p.destination);
    if (meta && p.destination.trim().startsWith("+") && d.length < meta[3]) {
      issues.push({ kind: "phone", message: `This phone number is too short for ${meta[2]}.` });
    }
  }
  const amount = Number((p.amount || "").trim());
  if (!p.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
    issues.push({ kind: "amount", message: "Add an amount." });
  }
  if (!(p.currency || "").trim()) {
    issues.push({ kind: "currency", message: "Add the currency they get." });
  }
  return issues;
}

export function fixQueue(people: Person[]): Person[] {
  return people.filter((p) => checkPerson(p).length > 0);
}

/** "Same for everyone": each person gets `amount` worth in the source currency. */
export function applySameAmount(people: Person[], amount: string, sourceCurrency: string): Person[] {
  return people.map((p) => ({ ...p, amount, currency: sourceCurrency }));
}

// ---------------------------------------------------------------------------
// CSV / paste

const HEADER_ALIASES: Record<string, keyof Person> = {
  name: "name",
  recipient: "name",
  recipient_name: "name",
  full_name: "name",
  phone: "destination",
  phone_number: "destination",
  mobile: "destination",
  msisdn: "destination",
  destination: "destination",
  wallet: "destination",
  wallet_address: "destination",
  address: "destination",
  account: "destination",
  country: "country",
  country_code: "country",
  network: "network",
  provider: "network",
  operator: "network",
  chain: "network",
  amount: "amount",
  currency: "currency",
  reference: "reference",
  ref: "reference",
  memo: "reference",
};

function splitLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (ch === delimiter && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Parse a CSV/TSV (or a paste from a spreadsheet) with a header row. */
export function peopleFromCsv(text: string): { people: Person[]; ignored: string[] } {
  const lines = (text || "").replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { people: [], ignored: [] };
  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const headers = splitLine(lines[0], delimiter).map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const fields = headers.map((h) => HEADER_ALIASES[h] ?? null);
  const ignored = headers.filter((_, i) => fields[i] === null && headers[i]);
  const people = lines.slice(1).map((line) => {
    const cells = splitLine(line, delimiter);
    const person = emptyPerson();
    fields.forEach((field, i) => {
      if (field && field !== "id" && cells[i] !== undefined && !person[field]) {
        person[field] = cells[i];
      }
    });
    person.country = person.country.toUpperCase();
    person.currency = person.currency.toUpperCase();
    return person;
  });
  return { people: people.filter((p) => p.name || p.destination || p.amount), ignored };
}

export function sampleCsv(): string {
  return [
    "recipient_name,phone,wallet,chain,country,network,amount,currency,reference",
    "Jane Mukami,+254712345678,,,KE,M-Pesa,1500,KES,PAY-001",
    "Ama Mensah,+233241234567,,,GH,MTN,200,GHS,PAY-002",
    `Alex Guide,,G${"A".repeat(55)},Stellar,,,5,USDC,PAY-003`,
  ].join("\n");
}

/** Rows for `POST /v1/payouts/batches/preview`. */
export function toPreviewRows(people: Person[]): Array<Record<string, string>> {
  return people.map((p) => {
    const kind = destinationKind(p.destination);
    const row: Record<string, string> = {};
    if (kind === "phone") {
      row.phone = p.destination.trim();
      if (p.country.trim()) row.country = p.country.trim().toUpperCase();
      if (p.network.trim()) row.network = p.network.trim();
    } else {
      row.destination = p.destination.trim();
      if (kind === "evm" && p.network.trim()) row.network = p.network.trim();
    }
    if (p.name.trim()) row.recipient_name = p.name.trim();
    row.amount = p.amount.trim();
    row.currency = p.currency.trim().toUpperCase();
    if (p.reference.trim()) row.reference = p.reference.trim();
    return row;
  });
}

// ---------------------------------------------------------------------------
// Wire normalization

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export type RunPreviewItem = {
  rowIndex: number;
  rail: string;
  recipientLabel: string;
  recipientName: string | null;
  amount: string;
  currency: string;
  status: "ready" | "error";
  error: string | null;
  destinationName: string | null;
  fee: string | null;
  debit: string | null;
  receiveAmount: string | null;
  receiveCurrency: string | null;
  rate: string | null;
};

export type RunPreview = {
  token: string;
  label: string | null;
  readyCount: number;
  errorCount: number;
  source: { accountId: string; currency: string; network: string | null; kind: string; available: string | null } | null;
  totals: { currency: string; totalDebit: string; totalFee: string; complete: boolean; covered: boolean | null; shortfall: string | null };
  items: RunPreviewItem[];
};

export function normalizeRunPreview(raw: unknown): RunPreview {
  const o = rec(raw);
  const token = text(o.preview_token);
  if (!token) throw new Error("The payment preview is missing. Try again.");
  const items = (Array.isArray(o.items) ? o.items : []).map((r, i): RunPreviewItem => {
    const x = rec(r);
    return {
      rowIndex: num(x.row_index) || i + 1,
      rail: text(x.rail) ?? "unknown",
      recipientLabel: text(x.recipient_label) ?? "",
      recipientName: text(x.recipient_name),
      amount: text(x.amount) ?? "",
      currency: text(x.currency) ?? "",
      status: text(x.status) === "error" ? "error" : "ready",
      error: text(x.error),
      destinationName: text(x.destination_name),
      fee: text(x.fee),
      debit: text(x.debit),
      receiveAmount: text(x.receive_amount),
      receiveCurrency: text(x.receive_currency),
      rate: text(x.rate),
    };
  });
  const s = rec(o.source);
  const t = rec(o.totals);
  return {
    token,
    label: text(o.label),
    readyCount: typeof o.ready_count === "number" ? o.ready_count : items.filter((i) => i.status === "ready").length,
    errorCount: typeof o.error_count === "number" ? o.error_count : items.filter((i) => i.status === "error").length,
    source: text(s.currency)
      ? { accountId: text(s.account_id) ?? "", currency: text(s.currency) ?? "", network: text(s.network), kind: text(s.kind) ?? "", available: text(s.available) }
      : null,
    totals: {
      currency: text(t.currency) ?? text(s.currency) ?? "",
      totalDebit: text(t.total_debit) ?? "0",
      totalFee: text(t.total_fee) ?? "0",
      complete: t.complete !== false,
      covered: typeof t.covered === "boolean" ? t.covered : null,
      shortfall: text(t.shortfall),
    },
    items,
  };
}

export type RunItemStatus = "pending" | "processing" | "completed" | "failed";

export type RunItem = {
  id: number | null;
  rowIndex: number;
  rail: string;
  recipientLabel: string;
  recipientName: string | null;
  amount: string;
  currency: string;
  status: RunItemStatus;
  txHash: string | null;
  failureCode: string | null;
  lastError: string | null;
  countryCode: string | null;
  reference: string | null;
  debitAmount: string | null;
  debitCurrency: string | null;
  rate: string | null;
  sendId: string | null;
  merchantOrderId: number | null;
  receiptNo: string | null;
  completedAt: string | null;
};

export type RunCounts = { pending: number; processing: number; completed: number; failed: number };

export type Run = {
  id: string;
  status: string;
  label: string | null;
  sourceKind: string | null;
  sourceCurrency: string | null;
  sourceNetwork: string | null;
  totalDebit: string | null;
  totalFee: string | null;
  totalItems: number;
  createdAt: string | null;
  finishedAt: string | null;
  counts: RunCounts;
  items: RunItem[];
};

const ITEM_STATUSES = new Set<RunItemStatus>(["pending", "processing", "completed", "failed"]);

function itemStatus(value: unknown): RunItemStatus {
  const s = (text(value) ?? "").toLowerCase();
  return ITEM_STATUSES.has(s as RunItemStatus) ? (s as RunItemStatus) : "processing";
}

export function normalizeRun(raw: unknown): Run {
  const o = rec(raw);
  const id = text(o.id ?? o.batch_id);
  if (!id) throw new Error("This payment could not be loaded.");
  const items = (Array.isArray(o.items) ? o.items : []).map((r, i): RunItem => {
    const x = rec(r);
    return {
      id: typeof x.id === "number" ? x.id : null,
      rowIndex: num(x.row_index) || i + 1,
      rail: text(x.rail) ?? "",
      recipientLabel: text(x.recipient_label) ?? "",
      recipientName: text(x.recipient_name),
      amount: text(x.amount) ?? "",
      currency: text(x.currency) ?? "",
      status: itemStatus(x.status),
      txHash: text(x.tx_hash),
      failureCode: text(x.failure_code),
      lastError: text(x.last_error),
      countryCode: text(x.country_code),
      reference: text(x.reference),
      debitAmount: text(x.debit_amount),
      debitCurrency: text(x.debit_currency),
      rate: text(x.rate),
      sendId: text(x.send_id),
      merchantOrderId: typeof x.merchant_order_id === "number" ? x.merchant_order_id : null,
      receiptNo: text(x.receipt_no),
      completedAt: text(x.completed_at),
    };
  });
  const c = rec(o.counts);
  const counts: RunCounts = Object.keys(c).length
    ? { pending: num(c.pending), processing: num(c.processing), completed: num(c.completed), failed: num(c.failed) }
    : items.reduce<RunCounts>((acc, it) => ({ ...acc, [it.status]: acc[it.status] + 1 }), { pending: 0, processing: 0, completed: 0, failed: 0 });
  return {
    id,
    status: (text(o.status) ?? "processing").toLowerCase(),
    label: text(o.label),
    sourceKind: text(o.source_kind),
    sourceCurrency: text(o.source_currency),
    sourceNetwork: text(o.source_network),
    totalDebit: text(o.total_debit),
    totalFee: text(o.total_fee),
    totalItems: num(o.total_items) || items.length,
    createdAt: text(o.created_at),
    finishedAt: text(o.finished_at),
    counts,
    items,
  };
}

export function normalizeRunList(raw: unknown): Run[] {
  const list = rec(raw).batches;
  return Array.isArray(list) ? list.map(normalizeRun) : [];
}

export type Tone = "brand" | "success" | "warning" | "danger" | "neutral";

export function runStatusView(status: string): { label: string; tone: Tone } {
  switch ((status || "").toLowerCase()) {
    case "completed":
      return { label: "Completed", tone: "success" };
    case "partially_failed":
      return { label: "Needs attention", tone: "warning" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    default:
      return { label: "Sending", tone: "brand" };
  }
}

export function itemStatusView(status: RunItemStatus): { label: string; tone: Tone } {
  switch (status) {
    case "completed":
      return { label: "Paid", tone: "success" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "pending":
      return { label: "Queued", tone: "neutral" };
    default:
      return { label: "Sending", tone: "brand" };
  }
}

export function runProgress(run: Run): { total: number; paid: number; sending: number; queued: number; failed: number; pct: number } {
  const { pending, processing, completed, failed } = run.counts;
  const total = pending + processing + completed + failed || run.totalItems;
  return { total, paid: completed, sending: processing, queued: pending, failed, pct: total ? Math.round((completed / total) * 100) : 0 };
}

/**
 * The run's status as the user should see it. Once every row has settled the
 * counts decide, so a status Mboka hasn't rolled up yet (or a word we don't
 * know) never leaves a finished payment stuck on "Sending".
 */
export function runStatus(run: Run): string {
  const { pending, processing, completed, failed } = run.counts;
  const total = pending + processing + completed + failed;
  if (total === 0 || pending + processing > 0) return run.status;
  if (failed === 0) return "completed";
  return completed === 0 ? "failed" : "partially_failed";
}

export function isRunActive(run: Run): boolean {
  const { pending, processing, completed, failed } = run.counts;
  if (pending + processing + completed + failed > 0) return pending + processing > 0;
  return run.status === "processing";
}

/** Plain-language reason a payout failed. */
export function explainItemFailure(item: RunItem): string {
  const known: Record<string, string> = {
    quote_rejected: "The payout was rejected. Check the phone number and country.",
    quote_expired: "The price expired before it was sent. Send it again.",
    upstream_error: "The payout provider had a temporary error. Send it again.",
    rate_limited: "The provider was busy. Send it again in a moment.",
    unconfirmed: "We couldn't confirm this payout. Check with support before sending it again.",
    stellar_rejected: "The wallet couldn't receive this payment (often a missing trustline).",
    insufficient_funds: "There wasn't enough in the account when this payout was sent.",
    name_mismatch: "The name doesn't match the account holder.",
  };
  return (item.failureCode && known[item.failureCode]) || item.lastError || "This payout didn't go through.";
}

// ---------------------------------------------------------------------------
// API

const base = (entityId: string, accountId: string) =>
  `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/payout-batches`;

export function newRunIdempotencyKey(): string {
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : Math.random().toString(36).slice(2);
  return `mboka-run-${rand}`.slice(0, 64);
}

export const sendToManyApi = {
  async preview(args: { entityId: string; accountId: string; label?: string; people: Person[]; idempotencyKey: string }): Promise<RunPreview> {
    const raw = await apiEnvelope<unknown>("POST", "/v1/payouts/batches/preview", {
      entity_id: args.entityId,
      account_id: args.accountId,
      label: (args.label || "").trim() || undefined,
      rows: toPreviewRows(args.people),
      allow_partial: true,
      idempotency_key: args.idempotencyKey.slice(0, 64),
    });
    return normalizeRunPreview(raw);
  },

  async confirm(entityId: string, accountId: string, previewToken: string): Promise<Run> {
    const raw = await apiEnvelope<unknown>("POST", "/v1/payouts/batches/confirm", {
      entity_id: entityId,
      account_id: accountId,
      preview_token: previewToken,
    });
    return normalizeRun(raw);
  },

  async list(entityId: string, accountId: string, limit = 50): Promise<Run[]> {
    return normalizeRunList(await apiEnvelope<unknown>("GET", `${base(entityId, accountId)}?limit=${limit}`));
  },

  async get(entityId: string, accountId: string, runId: string): Promise<Run> {
    return normalizeRun(await apiEnvelope<unknown>("GET", `${base(entityId, accountId)}/${encodeURIComponent(runId)}`));
  },

  async sync(entityId: string, accountId: string, runId: string): Promise<Run> {
    return normalizeRun(await apiEnvelope<unknown>("POST", `${base(entityId, accountId)}/${encodeURIComponent(runId)}/sync`));
  },

  exportRun(entityId: string, accountId: string, runId: string, format: "pdf" | "csv") {
    return apiDownloadBlob(`${base(entityId, accountId)}/${encodeURIComponent(runId)}/export?format=${format}`);
  },

  receipt(entityId: string, accountId: string, runId: string, itemId: number) {
    return apiDownloadBlob(`${base(entityId, accountId)}/${encodeURIComponent(runId)}/items/${itemId}/receipt`);
  },
};
