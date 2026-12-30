import { ApiRequestError, apiEnvelope } from "@/lib/apiClient";

export type SendVia = "none" | "email" | "whatsapp" | "both";
export type InvoiceMethod = "usdc" | "usdt" | "mpesa" | "bank";
export type SettlementPreference = "asset" | "stellar_usdc" | "USD" | "KES" | "EUR";

export type LineItem = {
  name: string;
  detail?: string;
  qty: number;
  unit_price: string;
};

export type DraftPayload = {
  line_items: LineItem[] | Record<string, unknown>[];
  currency: string;
  notes?: string | null;
  client_name?: string | null;
  client_email?: string | null;
  client_phone?: string | null;
  description?: string | null;
  amount?: string | null;
  methods?: InvoiceMethod[];
  settlement?: SettlementPreference | null;
  allow_partial?: boolean;
  email_on_create?: boolean;
  note?: string | null;
  due_date?: string | null;
  network?: "stellar" | null;
  timeline?: { event: string; at: string }[];
  /** Bill a saved recipient: blank client fields are filled from it on issue. */
  recipient_id?: string | null;
  /** Save a newly typed client to Recipients when the invoice is issued. */
  save_client_as_recipient?: boolean;
};

export type InvoiceStatus =
  | "issued"
  | "sent"
  | "paid"
  | "void"
  | "canceled"
  | "pending"
  | "partially_paid"
  | "expired"
  | "failed";

export type InvoiceDraft = {
  id: number;
  business_id: number;
  title: string | null;
  due_date: string | null;
  payload: DraftPayload;
  created_at: string | null;
  updated_at: string | null;
};

export type Invoice = {
  id: number;
  business_id: number;
  draft_id: number | null;
  invoice_number: string;
  status: string;
  ui_status?: string | null;
  payload: DraftPayload;
  send_via: string | null;
  sent_at: string | null;
  paid_at: string | null;
  public_token: string | null;
  created_at: string | null;
  updated_at: string | null;
  expected_amount?: string | null;
  amount_received?: string | null;
  outstanding_balance?: string | null;
  stellar_memo?: string | null;
  receiving_address?: string | null;
  due_date?: string | null;
};

export type InvoiceSummary = {
  total_invoiced: string;
  total_paid: string;
  total_pending: string;
  total_overdue: string;
  currency: string;
};

export type InvoicePayment = {
  id: string;
  invoice_id: number;
  method: string;
  amount: string;
  currency: string;
  status: string;
  source_chain?: string | null;
  source_tx?: string | null;
  stellar_tx?: string | null;
  reference?: string | null;
  received_at?: string | null;
};

export type InvoiceList = { items: Invoice[]; total: number; limit: number; offset: number };

export type UiInvoiceStatus =
  | "draft"
  | "pending"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export type InvoiceListRow = {
  id: number;
  displayId: string;
  customer: string;
  amountLabel: string;
  methods: InvoiceMethod[];
  status: UiInvoiceStatus;
  statusLabel: string;
  dueLabel: string;
};

const STATUS_LABELS: Record<UiInvoiceStatus, string> = {
  draft: "Draft",
  pending: "Pending",
  partially_paid: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
};

export const FORBIDDEN_INVOICE_UI_STRINGS = [
  "pay.mboka.co",
  "payment link",
  "Copy link",
  "Copy payment link",
] as const;

const INVOICE_FIAT_CURRENCIES = new Set(["USD", "EUR", "KES", "GBP"]);

/** ISO 4217 codes only — USDC/USDT must not be passed to Intl currency formatters. */
export function normalizeInvoiceDisplayCurrency(currency: string | undefined | null): string {
  const code = (currency || "USD").toUpperCase();
  return INVOICE_FIAT_CURRENCIES.has(code) ? code : "USD";
}

export function formatMoneyAmount(amount: number, currency: string): string {
  const ccy = normalizeInvoiceDisplayCurrency(currency);
  try {
    return amount.toLocaleString("en-US", { style: "currency", currency: ccy });
  } catch {
    return `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
  }
}

export function formatInvoiceAmount(amount: string | number, currency: string): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return `0.00 ${currency}`;
  return `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function resolveUiStatus(inv: Invoice): UiInvoiceStatus {
  const ui = inv.ui_status as UiInvoiceStatus | undefined;
  if (ui && ui in STATUS_LABELS) return ui;
  const st = inv.status.toLowerCase();
  if (st === "paid") return "paid";
  if (st === "partially_paid") return "partially_paid";
  if (st === "canceled" || st === "void") return "cancelled";
  if (st === "expired") return "overdue";
  return "pending";
}

function invoiceAmount(inv: Invoice): number {
  const payload: DraftPayload = inv.payload ?? { currency: "USD", line_items: [] };
  const raw =
    inv.expected_amount ??
    payload.amount ??
    lineItemsTotal(payload.line_items as LineItem[]);
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/** Client-side fallback when `/v1/invoices/summary` is unavailable on older API builds. */
export function summarizeInvoices(items: Invoice[]): InvoiceSummary {
  let totalInvoiced = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let totalOverdue = 0;
  let currency = "USD";
  for (const inv of items) {
    const payload = inv.payload ?? { currency: "USD", line_items: [] };
    currency = payload.currency || currency;
    const amt = invoiceAmount(inv);
    if (amt <= 0) continue;
    totalInvoiced += amt;
    const received = Number(inv.amount_received ?? 0);
    const ui = resolveUiStatus(inv);
    if (ui === "paid") {
      totalPaid += amt;
    } else if (ui === "overdue") {
      totalOverdue += Math.max(0, amt - received);
    } else if (ui === "pending" || ui === "partially_paid") {
      totalPending += Math.max(0, amt - received);
    }
  }
  return {
    total_invoiced: String(totalInvoiced),
    total_paid: String(totalPaid),
    total_pending: String(totalPending),
    total_overdue: String(totalOverdue),
    currency: normalizeInvoiceDisplayCurrency(currency),
  };
}

export function mapInvoiceToListRow(inv: Invoice): InvoiceListRow {
  const payload: DraftPayload = inv.payload ?? { currency: "USD", line_items: [] };
  const currency = payload.currency || "USD";
  const amount =
    inv.expected_amount ??
    payload.amount ??
    lineItemsTotal(payload.line_items as LineItem[]);
  return {
    id: inv.id,
    displayId: inv.invoice_number.toUpperCase(),
    customer: payload.client_name || "—",
    amountLabel: formatInvoiceAmount(String(amount), currency),
    methods: (payload.methods ?? []) as InvoiceMethod[],
    status: resolveUiStatus(inv),
    statusLabel: STATUS_LABELS[resolveUiStatus(inv)],
    dueLabel: payload.due_date || inv.due_date || "—",
  };
}

export function lineItemsTotal(items: LineItem[] | undefined): string {
  if (!items?.length) return "0";
  let sum = 0;
  for (const item of items) {
    const qty = Number(item.qty ?? 1);
    const unit = Number(item.unit_price ?? 0);
    sum += qty * unit;
  }
  return String(sum);
}

export function buildCreatePayloadFromWizard(input: {
  clientName: string;
  clientEmail: string;
  clientPhone?: string | null;
  /** The saved recipient being billed, when picked from Recipients. */
  recipientId?: string | null;
  saveClientAsRecipient?: boolean;
  currency: string;
  description: string;
  dueDate: string;
  lineItems: LineItem[];
  methods: InvoiceMethod[];
  settlement: SettlementPreference;
  allowPartial: boolean;
  emailOnCreate: boolean;
  note?: string;
}): DraftPayload {
  const total = lineItemsTotal(input.lineItems);
  return {
    currency: input.currency,
    client_name: input.clientName,
    client_email: input.clientEmail,
    description: input.description,
    due_date: input.dueDate,
    amount: total,
    line_items: input.lineItems,
    methods: input.methods,
    settlement: input.settlement,
    allow_partial: input.allowPartial,
    email_on_create: input.emailOnCreate,
    note: input.note ?? null,
    network: input.methods.includes("usdc") ? "stellar" : null,
    ...(input.clientPhone ? { client_phone: input.clientPhone } : {}),
    ...(input.recipientId ? { recipient_id: input.recipientId } : {}),
    ...(input.saveClientAsRecipient && !input.recipientId ? { save_client_as_recipient: true } : {}),
  };
}

export function shareMessage(inv: Invoice): string {
  const row = mapInvoiceToListRow(inv);
  return `Invoice ${row.displayId} — ${row.amountLabel}, due ${row.dueLabel}. Payment details are in the attached PDF. Please use ${row.displayId} as your reference.`;
}

export function assertInvoiceUiCopyClean(text: string): void {
  for (const forbidden of FORBIDDEN_INVOICE_UI_STRINGS) {
    if (text.toLowerCase().includes(forbidden.toLowerCase())) {
      throw new Error(`Forbidden invoice UI copy: ${forbidden}`);
    }
  }
  if (/\bcard\b/i.test(text) && /payment method/i.test(text)) {
    throw new Error("Card must not appear as invoice payment method");
  }
}

/** Mboka `GET /v1/invoices` validates `limit` with `le=200`. */
export const INVOICE_LIST_MAX_LIMIT = 200;

export function clampInvoiceListLimit(limit?: number): number {
  if (limit == null) return 50;
  return Math.max(1, Math.min(limit, INVOICE_LIST_MAX_LIMIT));
}

export const invoicesApi = {
  nextId: () => apiEnvelope<{ next_invoice_number: string }>("GET", "/v1/invoices/next-id"),

  createDraft: (title: string | null, payload: DraftPayload, due_date?: string | null) =>
    apiEnvelope<InvoiceDraft>("POST", "/v1/invoices/drafts", { title, due_date, payload }),

  issue: (draft_id: number, send_via: SendVia = "none") =>
    apiEnvelope<Invoice>("POST", "/v1/invoices", { draft_id, send_via }),

  list: (params?: {
    status?: string;
    payment_method?: string;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.payment_method) qs.set("payment_method", params.payment_method);
    if (params?.limit != null) qs.set("limit", String(clampInvoiceListLimit(params.limit)));
    if (params?.offset != null) qs.set("offset", String(params.offset));
    const query = qs.toString();
    return apiEnvelope<InvoiceList>("GET", `/v1/invoices${query ? `?${query}` : ""}`);
  },

  listDrafts: () => apiEnvelope<{ items: InvoiceDraft[]; total: number }>("GET", "/v1/invoices/drafts"),

  deleteDraft: (id: number) => apiEnvelope<null>("DELETE", `/v1/invoices/drafts/${id}`),

  summary: () => apiEnvelope<InvoiceSummary>("GET", "/v1/invoices/summary"),

  get: (id: number) => apiEnvelope<Invoice>("GET", `/v1/invoices/${id}`),

  payments: (id: number) =>
    apiEnvelope<{ items: InvoicePayment[]; total: number }>("GET", `/v1/invoices/${id}/payments`),

  markPaid: (id: number, body?: { paid_at?: string; reference?: string; payment_method?: string }) =>
    apiEnvelope<Invoice>("POST", `/v1/invoices/${id}/mark-paid`, body ?? {}),

  manualPayment: (
    id: number,
    body: { amount: string; method: InvoiceMethod; reference?: string },
  ) => apiEnvelope<Invoice>("POST", `/v1/invoices/${id}/payments/manual`, body),

  send: (id: number, send_via: SendVia) =>
    apiEnvelope<Invoice>("POST", `/v1/invoices/${id}/send`, { send_via }),

  sendReminder: (id: number, send_via: SendVia = "email") =>
    apiEnvelope<Invoice>("POST", `/v1/invoices/${id}/send-reminder`, { send_via }),

  cancel: (id: number) => apiEnvelope<Invoice>("POST", `/v1/invoices/${id}/cancel`, {}),

  duplicate: (id: number) => apiEnvelope<InvoiceDraft>("POST", `/v1/invoices/${id}/duplicate`, {}),

  remove: (id: number) => apiEnvelope<null>("DELETE", `/v1/invoices/${id}`),

  async downloadPdf(id: number): Promise<{ blob: Blob; filename: string }> {
    const res = await fetch(`/api/mboka/v1/invoices/${id}/pdf`, {
      method: "POST",
      credentials: "same-origin",
    });
    if (!res.ok) {
      let message = `Download failed (${res.status})`;
      try {
        const json = (await res.json()) as { message?: string };
        if (json?.message) message = json.message;
      } catch {
        /* binary error */
      }
      throw new ApiRequestError(message, res.status);
    }
    const disposition = res.headers.get("content-disposition") || "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename = match?.[1] ?? `invoice-${id}.pdf`;
    return { blob: await res.blob(), filename };
  },
};

export async function listAllInvoices(params?: {
  status?: string;
  payment_method?: string;
}): Promise<Invoice[]> {
  const all: Invoice[] = [];
  let offset = 0;
  for (let page = 0; page < 50; page++) {
    const res = await invoicesApi.list({
      ...params,
      limit: INVOICE_LIST_MAX_LIMIT,
      offset,
    });
    all.push(...res.items);
    if (all.length >= res.total || res.items.length === 0) break;
    offset += res.items.length;
  }
  return all;
}

/** Uses `/v1/invoices/summary` when present; otherwise paginates list + `summarizeInvoices`. */
export async function fetchInvoiceSummary(): Promise<InvoiceSummary> {
  try {
    return await invoicesApi.summary();
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 401) throw err;
  }
  return summarizeInvoices(await listAllInvoices());
}

/** Older Mboka builds may not expose `GET /v1/invoices/{id}/payments` yet. */
export async function fetchInvoicePayments(
  invoiceId: number,
): Promise<{ items: InvoicePayment[]; total: number }> {
  try {
    return await invoicesApi.payments(invoiceId);
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 404) {
      return { items: [], total: 0 };
    }
    throw err;
  }
}

/** Legacy helper for simple flows. */
export function buildSimpleDraftPayload(clientName: string, amountUsd: string): DraftPayload {
  return {
    currency: "USD",
    client_name: clientName,
    methods: ["usdc"],
    line_items: [{ name: clientName, qty: 1, unit_price: amountUsd }],
    amount: amountUsd,
    network: "stellar",
  };
}
