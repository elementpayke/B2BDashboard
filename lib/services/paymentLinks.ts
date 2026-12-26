/**
 * Payment links: a business shares a link, a payer pays it by bank (EUR/GBP
 * open banking) or Interac (CAD), and the money lands in the business's own
 * account. Business routes go through the typed client; the public pay page
 * calls the same-origin /api/pay BFF routes, which sign the payer's IP.
 */
import { mboka, type MbokaSchema } from "@/lib/api/mboka";
import { currencyIso, fiatAccountLabel } from "@/lib/services/depositAccounts";

export type PaymentLink = MbokaSchema<"PaymentLinkOut"> & {
  amount_mode?: "fixed" | "open";
  min_amount?: string | null;
  max_amount?: string | null;
  expires_at?: string | null;
  allow_cross_currency?: boolean;
};
export type PaymentLinkDetail = MbokaSchema<"PaymentLinkDetailOut">;
export type PaymentLinkPayment = MbokaSchema<"PaymentLinkPaymentOut">;
export type PaymentLinkCreate = {
  account_id: string;
  title: string;
  amount?: string | null;
  kind: "one_time" | "reusable";
  description?: string | null;
  methods?: string[];
  amount_mode?: "fixed" | "open";
  min_amount?: string | null;
  max_amount?: string | null;
  expires_at?: string | null;
  allow_cross_currency?: boolean;
};
export type LinkStatus = PaymentLink["status"] | "expired";
export type PaymentPhase = PaymentLinkPayment["status"];
export type Tone = "brand" | "success" | "warning" | "danger" | "neutral";

const LIMITS: Record<string, { min: string; max: string }> = {
  CAD: { min: "1.00", max: "25000.00" },
  EUR: { min: "1.00", max: "100000.00" },
  GBP: { min: "1.00", max: "100000.00" },
  USD: { min: "1.00", max: "100000.00" },
  NGN: { min: "1.00", max: "100000.00" },
  GHS: { min: "1.00", max: "100000.00" },
  AED: { min: "1.00", max: "100000.00" },
  MXN: { min: "1.00", max: "100000.00" },
  USDC: { min: "1.00", max: "100000.00" },
  USC: { min: "1.00", max: "100000.00" },
  USDT: { min: "1.00", max: "100000.00" },
  KES: { min: "20.00", max: "250000.00" },
  TZS: { min: "1000.00", max: "5000000.00" },
};

const METHODS_BY_CURRENCY: Record<string, string[]> = {
  CAD: ["interac", "bank_transfer"],
  EUR: ["open_banking", "bank_transfer"],
  GBP: ["open_banking", "bank_transfer"],
  USD: ["bank_transfer"],
  KES: ["momo", "mpesa", "bank_transfer"],
  TZS: ["momo", "bank_transfer"],
  NGN: ["bank_transfer"],
  GHS: ["bank_transfer"],
  AED: ["bank_transfer"],
  MXN: ["bank_transfer"],
  USDC: ["crypto", "bank_transfer"],
  USC: ["crypto", "bank_transfer"],
  USDT: ["bank_transfer"],
};

const KNOWN_METHODS = new Set(["interac", "open_banking", "bank_transfer", "momo", "mpesa", "crypto"]);
const LINK_STATUSES = new Set(["active", "paused", "paid", "expired"]);
const PHASES = new Set(["pending", "paid", "failed", "expired"]);
const NEXT_STEPS = new Set(["checkout", "interac_email", "instructions", "ussd", "none"]);
const READY = new Set(["active", "ready", "open", "opened"]);

export function methodsForCurrency(currency: string | null | undefined): string[] {
  return METHODS_BY_CURRENCY[String(currency || "").trim().toUpperCase()] ?? [];
}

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
  /** Ready accounts with a live rail can receive a link. Missing means eligible (legacy callers). */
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
  if (!linkLimits(currency)) return "This account can't take payment links yet";
  if (!ready) return `This ${currency} account isn't ready to receive yet`;
  return null;
}

export function linkAccounts(fiats: FiatLike[]): LinkAccount[] {
  return linkAccountChoices(fiats).filter((a) => a.eligible);
}

/** Every owned account for the create picker: eligible receiving accounts first. */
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
    const ready = READY.has(String(a.status || "").trim().toLowerCase());
    const reason = linkChoiceReason(currency, ready);
    const row: LinkAccount = {
      entityId: a.entityId,
      accountId: a.id,
      currency,
      label: name || (network ? `${currency} · ${network}` : currency),
      eligible: reason === null,
      reason,
      network,
      flagUrl: null,
    };
    (row.eligible ? eligible : rest).push(row);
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

export function linkFormErrors(input: {
  title: string;
  amount: string;
  currency: string;
  amountMode?: "fixed" | "open";
}): {
  title?: string;
  amount?: string;
} {
  const errors: { title?: string; amount?: string } = {};
  if (input.title.trim().length < 2) errors.title = "Give the link a name of at least 2 characters.";
  if (input.amountMode === "open") return errors;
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
  if (method === "bank_transfer") return "Bank transfer";
  if (method === "momo") return "Mobile money";
  if (method === "mpesa") return "M-Pesa";
  if (method === "crypto") return "Pay with USDC";
  return "Bank payment";
}

export function linkStatusView(status: string): { label: string; tone: Tone } {
  if (status === "active") return { label: "Active", tone: "brand" };
  if (status === "paid") return { label: "Paid", tone: "success" };
  if (status === "expired") return { label: "Expired", tone: "neutral" };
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
    return present(
      await mboka.post("/v1/entities/{entity_id}/payment-links", {
        path: { entity_id: entityId },
        // Generated spec still requires amount; open-amount links send 0.00 and amount_mode.
        body: { ...body, amount: body.amount ?? "0.00" } as MbokaSchema<"PaymentLinkCreateIn">,
      }),
    );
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
  amountMode: "fixed" | "open";
  minAmount: string | null;
  maxAmount: string | null;
  expiresAt: string | null;
  allowCrossCurrency: boolean;
  payCurrencies: string[];
};

export type PublicInstructions = {
  reference: string;
  amount: string;
  currency: string;
  fields: { label: string; value: string }[];
};

export type PublicPayment = {
  id: string;
  method: string;
  status: PaymentPhase;
  next: "checkout" | "interac_email" | "instructions" | "ussd" | "none";
  instructions: PublicInstructions | null;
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
    amountMode: r.amount_mode === "open" ? "open" : "fixed",
    minAmount: str(r.min_amount),
    maxAmount: str(r.max_amount),
    expiresAt: str(r.expires_at),
    allowCrossCurrency: r.allow_cross_currency === true,
    payCurrencies: Array.isArray(r.pay_currencies)
      ? r.pay_currencies.filter((c): c is string => typeof c === "string")
      : [],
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
  const instructionsRaw = r.instructions && typeof r.instructions === "object" ? (r.instructions as Record<string, unknown>) : null;
  const fields = Array.isArray(instructionsRaw?.fields)
    ? instructionsRaw!.fields
        .filter((f): f is { label: string; value: string } => Boolean(f && typeof f === "object" && typeof (f as { label?: unknown }).label === "string" && typeof (f as { value?: unknown }).value === "string"))
        .map((f) => ({ label: f.label, value: f.value }))
    : [];
  const instructions =
    instructionsRaw && str(instructionsRaw.reference) && str(instructionsRaw.amount) && str(instructionsRaw.currency)
      ? {
          reference: str(instructionsRaw.reference)!,
          amount: str(instructionsRaw.amount)!,
          currency: str(instructionsRaw.currency)!,
          fields,
        }
      : null;
  return { id, method, status: status as PaymentPhase, next: next as PublicPayment["next"], instructions };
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
    body: {
      method: string;
      payer: { name: string; email: string; phone?: string; channel?: string };
      country_code?: string;
      amount?: string;
      quote_id?: string;
      source_chain?: string;
    },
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
  async quote(
    linkId: string,
    body: { pay_currency: string; method: string; amount?: string },
  ): Promise<{ quote_id: string; pay_amount: string; pay_currency: string; receive_amount: string; receive_currency: string; expires_at: string; rate: string | null }> {
    const data = (await payCall(`${payBase(linkId)}/quotes`, { method: "POST", body: JSON.stringify(body) })) as Record<string, unknown>;
    const quote_id = str(data.quote_id);
    const pay_amount = str(data.pay_amount);
    const pay_currency = str(data.pay_currency);
    const receive_amount = str(data.receive_amount);
    const receive_currency = str(data.receive_currency);
    const expires_at = str(data.expires_at);
    if (!quote_id || !pay_amount || !pay_currency || !receive_amount || !receive_currency || !expires_at) {
      throw new Error("Something went wrong. Try again in a few minutes.");
    }
    return { quote_id, pay_amount, pay_currency, receive_amount, receive_currency, expires_at, rate: str(data.rate) };
  },
};
