/**
 * Payment links: a business shares a link, a payer pays it by bank (EUR/GBP
 * open banking) or Interac (CAD), and the money lands in the business's own
 * account. Business routes go through the typed client; the public pay page
 * calls the same-origin /api/pay BFF routes, which sign the payer's IP.
 */
import { mboka, type MbokaSchema } from "@/lib/api/mboka";
import { currencyIso, fiatAccountLabel } from "@/lib/services/depositAccounts";

export type PaymentLink = MbokaSchema<"PaymentLinkOut">;
export type PaymentLinkDetail = MbokaSchema<"PaymentLinkDetailOut">;
export type PaymentLinkPayment = MbokaSchema<"PaymentLinkPaymentOut">;
export type PaymentLinkCreate = MbokaSchema<"PaymentLinkCreateIn">;
export type LinkStatus = PaymentLink["status"];
export type PaymentPhase = PaymentLinkPayment["status"];
export type Tone = "brand" | "success" | "warning" | "danger" | "neutral";

const LIMITS: Record<string, { min: string; max: string }> = {
  CAD: { min: "1.00", max: "25000.00" },
  EUR: { min: "1.00", max: "100000.00" },
  GBP: { min: "1.00", max: "100000.00" },
};

const KNOWN_METHODS = new Set(["interac", "open_banking"]);
const LINK_STATUSES = new Set(["active", "paused", "paid"]);
const PHASES = new Set(["pending", "paid", "failed", "expired"]);
const NEXT_STEPS = new Set(["checkout", "interac_email", "none"]);
const READY = new Set(["active", "ready", "open", "opened"]);

/** Countries whose banks can pay a EUR link (the Aggregator's list); Germany is its default. */
export const EUR_BANK_COUNTRIES = [
  "DE", "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "GR", "HU", "IE", "IT", "LV",
  "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "CH",
] as const;

export function linkLimits(currency: string | null | undefined): { min: string; max: string } | null {
  return LIMITS[String(currency || "").trim().toUpperCase()] ?? null;
}

export type LinkAccount = {
  entityId: string;
  accountId: string;
  currency: string;
  label: string;
  /** Ready CAD/EUR/GBP can receive a link. Missing means eligible (legacy callers). */
  eligible?: boolean;
  /** Why the account is listed but not pickable. */
  reason?: string | null;
  network?: string | null;
  /** Flag image for fiat; null for stablecoins and currencies with no flag. */
  flagUrl?: string | null;
};

type FiatLike = {
  id?: string | null;
  entity_id?: string | null;
  currency?: string | null;
  status?: string | null;
  display_name?: string | null;
};

type StableLike = {
  id?: string | null;
  entityId?: string | null;
  currency?: string | null;
  status?: string | null;
  network?: string | null;
  displayName?: string | null;
};

export function isLinkReceivingAccount(account: Pick<LinkAccount, "currency" | "eligible">): boolean {
  if (account.eligible === false) return false;
  return Boolean(linkLimits(account.currency));
}

function flagUrlFor(currency: string): string | null {
  const iso = currencyIso(currency);
  return iso ? `https://flagcdn.com/w40/${iso}.png` : null;
}

function linkChoiceReason(currency: string, ready: boolean): string | null {
  if (!linkLimits(currency)) return "Payment links take CAD, EUR or GBP";
  if (!ready) return `This ${currency} account isn't ready to receive yet`;
  return null;
}

export function linkAccounts(fiats: FiatLike[]): LinkAccount[] {
  return linkAccountChoices(fiats).filter((a) => a.eligible);
}

/** Every owned account for the create picker: eligible CAD/EUR/GBP first. */
export function linkAccountChoices(fiats: FiatLike[], stables: StableLike[] = []): LinkAccount[] {
  const eligible: LinkAccount[] = [];
  const rest: LinkAccount[] = [];
  for (const a of fiats) {
    const currency = String(a.currency || "").trim().toUpperCase();
    if (!a.id || !a.entity_id || !currency) continue;
    const ready = READY.has(String(a.status || "").trim().toLowerCase());
    const reason = linkChoiceReason(currency, ready);
    const row: LinkAccount = {
      entityId: a.entity_id,
      accountId: a.id,
      currency,
      label: fiatAccountLabel(a),
      eligible: reason === null,
      reason,
      flagUrl: flagUrlFor(currency),
    };
    (row.eligible ? eligible : rest).push(row);
  }
  for (const a of stables) {
    const currency = String(a.currency || "").trim().toUpperCase();
    if (!a.id || !a.entityId || !currency) continue;
    const network = (a.network || "").trim() || null;
    const name = (a.displayName || "").trim();
    rest.push({
      entityId: a.entityId,
      accountId: a.id,
      currency,
      label: name || (network ? `${currency} · ${network}` : currency),
      eligible: false,
      reason: "Payment links take CAD, EUR or GBP",
      network,
      flagUrl: null,
    });
  }
  return [...eligible, ...rest];
}

/** "1,250.5" → "1250.50"; null when it isn't a plain amount with at most 2 decimals. */
export function normalizeAmountInput(raw: string): string | null {
  const text = String(raw || "").trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Number(text).toFixed(2);
}

const money = (value: string) =>
  Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function linkFormErrors(input: { title: string; amount: string; currency: string }): {
  title?: string;
  amount?: string;
} {
  const errors: { title?: string; amount?: string } = {};
  if (input.title.trim().length < 2) errors.title = "Give the link a name of at least 2 characters.";
  const amount = normalizeAmountInput(input.amount);
  const limits = linkLimits(input.currency);
  if (!amount || Number(amount) <= 0) {
    errors.amount = "Enter an amount like 250.00.";
  } else if (limits && Number(amount) < Number(limits.min)) {
    errors.amount = `The least a ${input.currency.toUpperCase()} link can ask for is ${money(limits.min)}.`;
  } else if (limits && Number(amount) > Number(limits.max)) {
    errors.amount = `The most a ${input.currency.toUpperCase()} link can ask for is ${money(limits.max)}.`;
  }
  return errors;
}

export function methodLabel(method: string): string {
  if (method === "open_banking") return "Pay by bank";
  if (method === "interac") return "Interac e-Transfer";
  return "Bank payment";
}

export function linkStatusView(status: string): { label: string; tone: Tone } {
  if (status === "active") return { label: "Active", tone: "brand" };
  if (status === "paid") return { label: "Paid", tone: "success" };
  return { label: "Paused", tone: "neutral" };
}

export function paymentStatusView(phase: string): { label: string; tone: Tone } {
  if (phase === "paid") return { label: "Paid", tone: "success" };
  if (phase === "failed") return { label: "Not paid", tone: "danger" };
  if (phase === "expired") return { label: "Expired", tone: "neutral" };
  return { label: "Waiting", tone: "warning" };
}

const EMAIL_RE = /^[^@\s]{1,64}@[^@\s]+\.[A-Za-z]{2,}$/;

export function payerErrors(input: { name: string; email: string }): { name?: string; email?: string } {
  const errors: { name?: string; email?: string } = {};
  if (!input.name.trim()) errors.name = "Enter your name.";
  if (!EMAIL_RE.test(input.email.trim())) errors.email = "Enter a valid email address.";
  return errors;
}

function present<T>(data: T | null | undefined): T {
  if (data == null) throw new Error("Couldn’t load payment links. Try again.");
  return data;
}

export const paymentLinksApi = {
  async list(entityId: string): Promise<PaymentLink[]> {
    const data = await mboka.get("/v1/entities/{entity_id}/payment-links", { path: { entity_id: entityId } });
    return present(data).payment_links;
  },
  async get(entityId: string, linkId: string): Promise<PaymentLinkDetail> {
    return present(
      await mboka.get("/v1/entities/{entity_id}/payment-links/{link_id}", {
        path: { entity_id: entityId, link_id: linkId },
      }),
    );
  },
  async create(entityId: string, body: PaymentLinkCreate): Promise<PaymentLink> {
    return present(await mboka.post("/v1/entities/{entity_id}/payment-links", { path: { entity_id: entityId }, body }));
  },
  async setStatus(entityId: string, linkId: string, status: "active" | "paused"): Promise<PaymentLink> {
    return present(
      await mboka.patch("/v1/entities/{entity_id}/payment-links/{link_id}", {
        path: { entity_id: entityId, link_id: linkId },
        body: { status },
      }),
    );
  },
};

// --- public pay page ---------------------------------------------------------

export type PublicLink = {
  id: string;
  businessName: string;
  title: string;
  description: string | null;
  amount: string;
  currency: string;
  status: LinkStatus;
  methods: string[];
};

export type PublicPayment = {
  id: string;
  method: string;
  status: PaymentPhase;
  next: "checkout" | "interac_email" | "none";
};

const str = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

export function normalizePublicLink(raw: unknown): PublicLink | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const title = str(r.title);
  const amount = str(r.amount);
  const currency = str(r.currency);
  const status = str(r.status);
  if (!id || !title || !amount || !currency || !status || !LINK_STATUSES.has(status)) return null;
  const methods = Array.isArray(r.methods) ? r.methods.filter((m): m is string => typeof m === "string" && KNOWN_METHODS.has(m)) : [];
  return {
    id,
    businessName: str(r.business_name) ?? "Mboka business",
    title,
    description: str(r.description),
    amount,
    currency: currency.toUpperCase(),
    status: status as LinkStatus,
    methods,
  };
}

export function normalizePublicPayment(raw: unknown): PublicPayment | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const method = str(r.method);
  const status = str(r.status);
  const next = str(r.next) ?? "none";
  if (!id || !method || !status || !PHASES.has(status) || !NEXT_STEPS.has(next)) return null;
  return { id, method, status: status as PaymentPhase, next: next as PublicPayment["next"] };
}

const payBase = (linkId: string) => `/api/pay/${encodeURIComponent(linkId)}`;

async function payCall(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  type Envelope = { status?: string; message?: string; data?: unknown };
  let body: Envelope | null = null;
  try {
    body = (await res.json()) as Envelope;
  } catch {
    body = null;
  }
  if (!res.ok || body?.status !== "success") {
    throw new Error(body?.message || "Something went wrong. Try again in a few minutes.");
  }
  return body.data;
}

function orFail<T>(value: T | null): T {
  if (value === null) throw new Error("Something went wrong. Try again in a few minutes.");
  return value;
}

export const publicPayApi = {
  async link(linkId: string): Promise<PublicLink> {
    return orFail(normalizePublicLink(await payCall(payBase(linkId))));
  },
  async start(
    linkId: string,
    body: { method: string; payer: { name: string; email: string }; country_code?: string },
  ): Promise<PublicPayment> {
    const data = await payCall(`${payBase(linkId)}/payments`, { method: "POST", body: JSON.stringify(body) });
    return orFail(normalizePublicPayment(data));
  },
  async status(linkId: string, paymentId: string): Promise<PublicPayment> {
    return orFail(normalizePublicPayment(await payCall(`${payBase(linkId)}/payments/${encodeURIComponent(paymentId)}`)));
  },
  checkoutHref(linkId: string, paymentId: string): string {
    return `${payBase(linkId)}/payments/${encodeURIComponent(paymentId)}/checkout`;
  },
};
