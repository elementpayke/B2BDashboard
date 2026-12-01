/** Payment-request (Interac / open banking) fund APIs via Mboka. */

import { apiEnvelope } from "@/lib/apiClient";

export type PaymentRequestMethod = "interac" | "open_banking" | "momo";

export type PaymentRequestPayer = {
  name?: string | null;
  email?: string | null;
};

export type PaymentRequest = {
  id: string;
  entity_id: string;
  account_id: string;
  method: string;
  status: string;
  currency?: string | null;
  amount?: string | null;
  client_ref?: string | null;
  requires_authentication?: boolean;
  requires_hosted_checkout?: boolean;
  redirect_url?: string | null;
  narration?: string | null;
  payer?: PaymentRequestPayer | null;
  reference_number?: string | null;
  security_question?: string | null;
  expires_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  failure?: { code?: string | null } | null;
};

export type PaymentRequestCreatePayload = {
  method: PaymentRequestMethod;
  amount: string;
  client_ref: string;
  redirect_url: string;
  narration: string;
  payer?: { name: string; email: string };
  country_code?: string;
};

const TERMINAL = new Set(["settled", "failed", "expired", "cancelled"]);

/** Interac request rules from Nuvion's Interac guide, enforced again by the Aggregator. */
export const INTERAC_MIN_AMOUNT = 1;
export const INTERAC_MAX_AMOUNT = 25_000;
export const INTERAC_NOTE_MIN = 5;
export const INTERAC_NOTE_MAX = 200;

/** Where a request stands, in the words the dashboard shows. */
export type PaymentRequestPhase = "sent" | "paid" | "expired" | "failed";

export function paymentRequestPhase(status: string | null | undefined): PaymentRequestPhase {
  const s = (status || "").trim().toLowerCase();
  if (s === "settled") return "paid";
  if (s === "expired") return "expired";
  if (s === "failed" || s === "cancelled") return "failed";
  return "sent";
}

export const PAYMENT_REQUEST_PHASE_LABEL: Record<PaymentRequestPhase, string> = {
  sent: "Sent",
  paid: "Paid",
  expired: "Expired",
  failed: "Not paid",
};

export const PAYMENT_REQUEST_PHASE_TONE: Record<PaymentRequestPhase, "warning" | "success" | "danger" | "neutral"> = {
  sent: "warning",
  paid: "success",
  expired: "neutral",
  failed: "danger",
};

function str(value: unknown): string | null {
  if (value === null || value === undefined || typeof value === "boolean") return null;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  return text || null;
}

/**
 * Normalize one payment request from Mboka. Fails closed: anything without an
 * id or status is dropped rather than shown with invented values.
 */
export function normalizePaymentRequest(raw: unknown): PaymentRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const status = str(r.status);
  if (!id || !status) return null;
  const payer = r.payer && typeof r.payer === "object" ? (r.payer as Record<string, unknown>) : null;
  const failure = r.failure && typeof r.failure === "object" ? (r.failure as Record<string, unknown>) : null;
  return {
    id,
    entity_id: str(r.entity_id) ?? "",
    account_id: str(r.account_id) ?? "",
    method: (str(r.method) ?? "").toLowerCase(),
    status: status.toLowerCase(),
    currency: str(r.currency)?.toUpperCase() ?? null,
    amount: str(r.amount),
    client_ref: str(r.client_ref),
    requires_authentication: r.requires_authentication === true,
    requires_hosted_checkout: r.requires_hosted_checkout === true,
    redirect_url: str(r.redirect_url),
    narration: str(r.narration),
    payer: payer ? { name: str(payer.name), email: str(payer.email) } : null,
    reference_number: str(r.reference_number),
    security_question: str(r.security_question),
    expires_at: str(r.expires_at),
    created_at: str(r.created_at),
    updated_at: str(r.updated_at),
    failure: failure ? { code: str(failure.code) } : null,
  };
}

function requireRequest(raw: unknown): PaymentRequest {
  const row = normalizePaymentRequest(raw);
  if (!row) throw new Error("Mboka returned a payment request we couldn’t read. Try again.");
  return row;
}

export function normalizePaymentRequestList(raw: unknown): PaymentRequest[] {
  const rows = raw && typeof raw === "object" ? (raw as { payment_requests?: unknown }).payment_requests : null;
  if (!Array.isArray(rows)) throw new Error("Mboka returned a request list we couldn’t read.");
  return rows.map(normalizePaymentRequest).filter((r): r is PaymentRequest => r !== null);
}

export function isTerminalPaymentRequestStatus(status: string | null | undefined): boolean {
  return TERMINAL.has((status || "").trim().toLowerCase());
}

/** Map fiat currency to Aggregator payment-request method when IBAN is unavailable. */
export function remittanceMethodForCurrency(
  currency: string | null | undefined,
): PaymentRequestMethod | null {
  const code = (currency || "").trim().toUpperCase();
  if (code === "CAD") return "interac";
  if (code === "EUR" || code === "GBP") return "open_banking";
  return null;
}

export function remittanceMethodLabel(method: PaymentRequestMethod): string {
  if (method === "interac") return "Interac";
  if (method === "open_banking") return "Open banking";
  return "Mobile money";
}

function listPaymentRequests(entityId: string, accountId: string, params?: { status?: string; limit?: number }) {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.limit != null) q.set("limit", String(params.limit));
  const qs = q.toString();
  return apiEnvelope<{ entity_id: string; account_id: string; payment_requests: PaymentRequest[] }>(
    "GET",
    `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/payment-requests${qs ? `?${qs}` : ""}`,
  );
}

export const paymentRequestsApi = {
  create: async (entityId: string, accountId: string, payload: PaymentRequestCreatePayload) =>
    requireRequest(
      await apiEnvelope<unknown>(
        "POST",
        `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/payment-requests`,
        payload,
      ),
    ),
  list: listPaymentRequests,
  get: async (entityId: string, accountId: string, requestId: string) =>
    requireRequest(
      await apiEnvelope<unknown>(
        "GET",
        `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/payment-requests/${encodeURIComponent(requestId)}`,
      ),
    ),
  /** Recent requests on one account, newest first, normalized. */
  recent: async (entityId: string, accountId: string, limit = 5) =>
    normalizePaymentRequestList(await listPaymentRequests(entityId, accountId, { limit })),
  confirm: (entityId: string, accountId: string, requestId: string) =>
    apiEnvelope<PaymentRequest>(
      "POST",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/payment-requests/${encodeURIComponent(requestId)}/confirm`,
    ),
};
