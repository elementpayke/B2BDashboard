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
  /** Other pay currencies, each with the methods the merchant left on. */
  pay_methods?: Record<string, string[]>;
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
  pay_methods?: Record<string, string[]>;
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

const KNOWN_METHODS = new Set(["interac", "open_banking", "bank_transfer", "momo", "mpesa", "crypto", "momo_collect", "bank_collect"]);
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

const STABLECOINS = new Set(["USDC", "USC", "USDT"]);
const code = (currency: string | null | undefined) => String(currency || "").trim().toUpperCase();

/** A "bank transfer" into a stablecoin account is a transfer from the payer's own wallet. */
export function isWalletTransfer(method: string, currency?: string | null): boolean {
  return method === "bank_transfer" && STABLECOINS.has(code(currency));
}

/** Mobile money collected in the payer's own country and settled as USDT (other African countries). */
export const COLLECT_METHOD = "momo_collect";
/** The same rail from the payer's bank. */
export const COLLECT_BANK_METHOD = "bank_collect";
export const isCollect = (method: string) => method === COLLECT_METHOD || method === COLLECT_BANK_METHOD;

/** Payer countries on the collect rail (mirrors the backend list). */
export const COLLECT_COUNTRIES = ["UG", "NG", "RW", "ZM", "MW", "BW", "KE", "TZ", "CM", "CG", "SN", "BJ", "TG", "CI", "ZA"] as const;

/** Accounts the collect rail can settle into, best first (mirrors the backend's COLLECT_ASSETS). */
const COLLECT_ASSETS: readonly (readonly [string, string])[] = [
  ["USDT", "POLYGON"],
  ["USDC", "BASE"],
  ["USDC", "SOLANA"],
];
const NETWORK_ALIASES: Record<string, string> = { SOL: "SOLANA", MATIC: "POLYGON" };

/** Whether mobile money and bank payments from other African countries can settle straight into this account. */
export function isCollectLanding(account: { currency: string; network?: string | null }): boolean {
  const raw = String(account.network || "").trim().toUpperCase();
  const network = NETWORK_ALIASES[raw] ?? raw;
  return COLLECT_ASSETS.some(([currency, chain]) => currency === code(account.currency) && chain === network);
}

/**
 * Ways to pay an account: its currency's rails, plus collection from other
 * African countries when the business has an account that rail can settle into
 * (this one, or another ready one the money is then converted from).
 */
export function methodsForAccount(
  account: { currency: string; network?: string | null },
  accounts: readonly { currency: string; network?: string | null; eligible?: boolean }[] = [],
): string[] {
  const base = methodsForCurrency(account.currency);
  if (base.length === 0) return base;
  const lands = isCollectLanding(account) || accounts.some((a) => a.eligible !== false && isCollectLanding(a));
  return lands ? [...base, COLLECT_METHOD, COLLECT_BANK_METHOD] : base;
}

export function methodLabel(method: string, currency?: string | null): string {
  if (method === COLLECT_METHOD) return "Mobile money";
  if (method === COLLECT_BANK_METHOD) return "Bank transfer";
  if (isWalletTransfer(method, currency)) return "Wallet transfer";
  if (method === "open_banking") return "Pay by bank";
  if (method === "interac") return "Interac e-Transfer";
  if (method === "bank_transfer") return "Bank transfer";
  if (method === "momo") return "Mobile money";
  if (method === "mpesa") return "M-Pesa";
  if (method === "crypto") return "Crypto checkout";
  return "Bank payment";
}

/** What the payer does, in one line under the method name. */
export function methodPayerHint(method: string, currency?: string | null): string {
  if (method === COLLECT_METHOD) return "Approve a prompt on your phone";
  if (method === COLLECT_BANK_METHOD) return "Send from your bank with our details";
  if (isWalletTransfer(method, currency)) return "Send from your own wallet";
  if (method === "open_banking") return "Approve it in your banking app";
  if (method === "interac") return "Approve a request in your bank";
  if (method === "momo" || method === "mpesa") return "Approve a prompt on your phone";
  if (method === "crypto") return "Pay with USDC on a secure checkout";
  return "Send from your bank with our details";
}

/** What the customer does, as the merchant reads it when choosing methods. */
export function methodMerchantHint(method: string, currency?: string | null): string {
  if (method === COLLECT_METHOD) return `Customers in ${COLLECT_COUNTRIES.length} African countries pay in their own currency`;
  if (method === COLLECT_BANK_METHOD) return `Customers in ${COLLECT_COUNTRIES.length} African countries pay from their bank`;
  if (isWalletTransfer(method, currency)) return "Customer sends to your wallet address";
  if (method === "open_banking") return "Customer approves it in their banking app";
  if (method === "interac") return "Customer approves a request from their bank";
  if (method === "momo" || method === "mpesa") return "Customer approves a prompt on their phone";
  if (method === "crypto") return "Customer pays on a secure checkout";
  return "Customer sends to your account details";
}

/** The pay button says what happens next. */
export function methodCta(method: string, currency?: string | null): string {
  if (method === COLLECT_METHOD) return "Send payment prompt";
  if (method === COLLECT_BANK_METHOD) return "Get bank details";
  if (isWalletTransfer(method, currency)) return "Get wallet address";
  if (method === "open_banking") return "Continue to your bank";
  if (method === "interac") return "Send Interac request";
  if (method === "mpesa") return "Send M-Pesa prompt";
  if (method === "momo") return "Send payment prompt";
  if (method === "crypto") return "Continue to checkout";
  return "Get bank details";
}

export const needsPhone = (method: string) => method === "momo" || method === "mpesa" || method === COLLECT_METHOD;

/** Phone rails and wallet transfers never use the payer's email (mirrors the backend). */
export function needsEmail(method: string, currency?: string | null): boolean {
  // The collect rail's provider needs an email for every payer.
  return isCollect(method) || (!needsPhone(method) && !isWalletTransfer(method, currency));
}

// --- collect rail: networks, ID check, quote ------------------------------------------

export type CollectNetwork = { id: string; name: string; minAmount: string | null; maxAmount: string | null };
export type CollectNetworks = { currency: string; networks: CollectNetwork[]; needsAdditionalId: string | null };

export const COLLECT_ID_TYPES = [
  { value: "national_id", label: "National ID" },
  { value: "passport", label: "Passport" },
  { value: "drivers_license", label: "Driving licence" },
] as const;
export type CollectIdType = (typeof COLLECT_ID_TYPES)[number]["value"];

export type CollectIdentity = { dob: string; idType: string; idNumber: string; address: string; additionalId: string };

/** Mirrors the backend checks so the payer hears about a problem before the round trip. */
export function collectDetailErrors(input: { method?: string; network: string; name: string; email: string; phone: string }): {
  network?: string;
  name?: string;
  email?: string;
  phone?: string;
} {
  const errors: { network?: string; name?: string; email?: string; phone?: string } = {};
  const bank = input.method === COLLECT_BANK_METHOD;
  if (!input.network) errors.network = bank ? "Choose your bank." : "Choose your mobile money network.";
  if (input.name.trim().split(/\s+/).filter(Boolean).length < 2) errors.name = "Enter your first and last name.";
  if (!EMAIL_RE.test(input.email.trim())) errors.email = "Enter a valid email address.";
  if (input.phone.replace(/\D/g, "").length < 8) {
    errors.phone = bank ? "Enter your phone number." : "Enter the mobile money number that will pay.";
  }
  return errors;
}

export function collectIdentityErrors(
  input: CollectIdentity,
  needsAdditionalId: string | null,
  now: Date = new Date(),
): { dob?: string; idNumber?: string; address?: string; additionalId?: string } {
  const errors: { dob?: string; idNumber?: string; address?: string; additionalId?: string } = {};
  const born = /^\d{4}-\d{2}-\d{2}$/.test(input.dob) ? new Date(`${input.dob}T00:00:00Z`) : null;
  if (!born || Number.isNaN(born.getTime())) {
    errors.dob = "Enter your date of birth.";
  } else {
    const adult = new Date(Date.UTC(born.getUTCFullYear() + 18, born.getUTCMonth(), born.getUTCDate()));
    if (adult.getTime() > now.getTime()) errors.dob = "You need to be 18 or older to pay this way.";
  }
  if (input.idNumber.trim().length < 4) errors.idNumber = "Enter your ID number.";
  if (input.address.trim().length < 5) errors.address = "Enter your full address.";
  if (needsAdditionalId && input.additionalId.trim().length < 4) {
    errors.additionalId = `Enter your ${needsAdditionalId.toUpperCase()}.`;
  }
  return errors;
}

export function normalizeCollectNetworks(raw: unknown): CollectNetworks | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const currency = str(r.currency);
  if (!currency || !Array.isArray(r.networks)) return null;
  const networks: CollectNetwork[] = [];
  for (const item of r.networks) {
    if (!item || typeof item !== "object") continue;
    const n = item as Record<string, unknown>;
    const id = str(n.id);
    const name = str(n.name);
    if (id && name) networks.push({ id, name, minAmount: str(n.min_amount), maxAmount: str(n.max_amount) });
  }
  return { currency: currency.toUpperCase(), networks, needsAdditionalId: str(r.needs_additional_id) };
}

// --- where a payer pays from ---------------------------------------------------

const CURRENCY_COUNTRIES: Record<string, readonly string[]> = {
  CAD: ["CA"],
  GBP: ["GB"],
  USD: ["US"],
  KES: ["KE"],
  TZS: ["TZ"],
  NGN: ["NG"],
  GHS: ["GH"],
  AED: ["AE"],
  MXN: ["MX"],
};

export function countriesForCurrency(currency: string | null | undefined): readonly string[] {
  const c = code(currency);
  return c === "EUR" ? EUR_BANK_COUNTRIES : (CURRENCY_COUNTRIES[c] ?? []);
}

/** A country a payer can pay from, with its currency and the methods on this link. */
export type PayOption = { countryCode: string | null; currency: string; methods: string[] };

export const payOptionKey = (option: PayOption) => `${option.countryCode ?? "any"}:${option.currency}`;

/** Flag for a payer country (same source as account flags); null for "any country". */
export function countryFlagUrl(countryCode: string | null | undefined): string | null {
  const cc = String(countryCode || "").trim().toLowerCase();
  return /^[a-z]{2}$/.test(cc) ? `https://flagcdn.com/w40/${cc}.png` : null;
}

/**
 * The option a payer starts on: their own country when the link takes it,
 * the only choice when there is one currency, otherwise none (they pick first).
 */
export function startPayOption(options: PayOption[], detectedCountry: string | null | undefined): PayOption | null {
  if (options.length === 0) return null;
  const detected = String(detectedCountry || "").trim().toUpperCase();
  const match = detected ? options.find((o) => o.countryCode === detected) : undefined;
  if (match) return match;
  return new Set(options.map((o) => o.currency)).size === 1 ? options[0]! : null;
}

// --- failure copy ---------------------------------------------------------------

export type FailureReason = "cancelled" | "declined" | "insufficient_funds" | "wrong_pin" | "timed_out";
const FAILURE_REASONS = new Set<string>(["cancelled", "declined", "insufficient_funds", "wrong_pin", "timed_out"]);

/** Says what happened and that nothing was charged, with one way forward. */
export function failureView(
  method: string,
  reason: FailureReason | null,
  currency?: string | null,
): { title: string; text: string; cta: string } {
  const phone = needsPhone(method);
  const wallet = method === "mpesa" ? "M-Pesa" : "mobile money";
  if (reason === "cancelled") {
    if (phone) return { title: "You cancelled the prompt", text: `Nothing was taken from your ${wallet}.`, cta: "Send the prompt again" };
    if (method === "interac") return { title: "The request was cancelled", text: "Nothing was taken from your account.", cta: "Send a new request" };
    return { title: method === "crypto" ? "You left the checkout" : "You cancelled at your bank", text: "Nothing was taken from your account.", cta: "Try again" };
  }
  if (reason === "wrong_pin") {
    return { title: "The PIN wasn’t accepted", text: `Send the prompt again and re-enter your ${wallet} PIN. You haven’t been charged.`, cta: "Send the prompt again" };
  }
  if (reason === "insufficient_funds") {
    return { title: phone ? `Not enough ${wallet} balance` : "Not enough balance", text: "Top up and try again, or pay another way. You haven’t been charged.", cta: "Try again" };
  }
  if (reason === "timed_out") {
    return { title: phone ? "The prompt ran out of time" : "The payment ran out of time", text: "Nothing was taken. Start again to get a new one.", cta: phone ? "Send the prompt again" : "Start again" };
  }
  if (reason === "declined") {
    if (method === "interac") return { title: "The request was declined", text: "The Interac request was declined in your bank. You haven’t been charged.", cta: "Send a new request" };
    if (phone) return { title: "The payment was declined", text: `Your ${wallet} provider declined it. You haven’t been charged.`, cta: "Send the prompt again" };
    return { title: "Your bank declined the payment", text: "Check with your bank, or pay another way. You haven’t been charged.", cta: "Try again" };
  }
  void currency;
  return { title: "Payment didn’t go through", text: "It was declined or cancelled. You haven’t been charged.", cta: "Try again" };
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

/** Only the fields the chosen method needs: phone for mobile money, email everywhere it is used. */
export function payerFormErrors(input: {
  method: string;
  currency?: string | null;
  name: string;
  email: string;
  phone: string;
}): { name?: string; email?: string; phone?: string } {
  const errors: { name?: string; email?: string; phone?: string } = {};
  if (!input.name.trim()) errors.name = "Enter your name.";
  if (needsEmail(input.method, input.currency) && !EMAIL_RE.test(input.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (needsPhone(input.method) && input.phone.replace(/\D/g, "").length < 9) {
    errors.phone = "Enter the phone number that will pay.";
  }
  return errors;
}

// --- merchant create flow ---------------------------------------------------------

export const EXPIRY_CHOICES = [
  { value: "never", label: "Never", hours: 0 },
  { value: "24h", label: "In 24 hours", hours: 24 },
  { value: "7d", label: "In 7 days", hours: 24 * 7 },
  { value: "30d", label: "In 30 days", hours: 24 * 30 },
] as const;
export type ExpiryChoice = (typeof EXPIRY_CHOICES)[number]["value"];

export function expiryIso(choice: ExpiryChoice, now: Date = new Date()): string | null {
  const hours = EXPIRY_CHOICES.find((c) => c.value === choice)?.hours ?? 0;
  return hours ? new Date(now.getTime() + hours * 3_600_000).toISOString() : null;
}

/** "Kenya" for KES, "Europe" for EUR, "Any country" for stablecoins. */
export function payFromLabel(currency: string, countryName: (code: string) => string | null | undefined): string {
  const countries = countriesForCurrency(currency);
  if (countries.length === 0) return "Any country";
  if (countries.length > 1) return "Europe";
  return countryName(countries[0]!) ?? countries[0]!;
}

/** Chat text for sharing: what it is for and the link, never account details. */
export function shareText(link: { title: string; url: string }): string {
  return `${link.title}: ${link.url}`;
}

export const whatsappHref = (link: { title: string; url: string }) =>
  `https://wa.me/?text=${encodeURIComponent(shareText(link))}`;

export type LinkFilter = "all" | "active" | "paid" | "paused" | "expired";
export const LINK_FILTERS: { value: LinkFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "paid", label: "Paid" },
  { value: "paused", label: "Paused" },
  { value: "expired", label: "Expired" },
];

export const isOpenAmount = (link: { amount_mode?: string | null }) => link.amount_mode === "open";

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
  /** One row per payer country. Built from methods and currencies when the backend sends none. */
  payOptions: PayOption[];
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
  /** Why a failed payment failed, when the rail said. */
  failureReason: FailureReason | null;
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
  const payCurrencies = Array.isArray(r.pay_currencies)
    ? r.pay_currencies.filter((c): c is string => typeof c === "string")
    : [];
  const linkCurrency = currency.toUpperCase();
  return {
    id,
    businessName: str(r.business_name) ?? "Mboka business",
    title,
    description: str(r.description),
    amount,
    currency: linkCurrency,
    status: status as LinkStatus,
    methods,
    amountMode: r.amount_mode === "open" ? "open" : "fixed",
    minAmount: str(r.min_amount),
    maxAmount: str(r.max_amount),
    expiresAt: str(r.expires_at),
    allowCrossCurrency: r.allow_cross_currency === true,
    payCurrencies,
    payOptions: normalizePayOptions(r.pay_options) ?? fallbackPayOptions(linkCurrency, methods, payCurrencies),
  };
}

function normalizePayOptions(raw: unknown): PayOption[] | null {
  if (!Array.isArray(raw)) return null;
  const out: PayOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const optionCurrency = str(o.currency)?.toUpperCase();
    const country = str(o.country_code)?.toUpperCase() ?? null;
    const optionMethods = Array.isArray(o.methods)
      ? o.methods.filter((m): m is string => typeof m === "string" && KNOWN_METHODS.has(m))
      : [];
    if (!optionCurrency || optionMethods.length === 0) continue;
    if (country !== null && !/^[A-Z]{2}$/.test(country)) continue;
    out.push({ countryCode: country, currency: optionCurrency, methods: optionMethods });
  }
  return out;
}

/** Same shape as the backend's pay_options, for a backend that doesn't send them yet. */
function fallbackPayOptions(currency: string, methods: string[], payCurrencies: string[]): PayOption[] {
  const rows: [string, string[]][] = [[currency, methods], ...payCurrencies.map((c): [string, string[]] => [c.toUpperCase(), methodsForCurrency(c)])];
  return rows.flatMap(([c, ms]) => {
    if (ms.length === 0) return [];
    const countries = countriesForCurrency(c);
    return (countries.length ? countries : [null]).map((countryCode) => ({ countryCode, currency: c, methods: ms }));
  });
}

export function normalizePublicInstructions(raw: unknown): PublicInstructions | null {
  if (!raw || typeof raw !== "object") return null;
  const instructionsRaw = raw as Record<string, unknown>;
  const fields = Array.isArray(instructionsRaw.fields)
    ? instructionsRaw.fields
        .filter((f): f is { label: string; value: string } => Boolean(f && typeof f === "object" && typeof (f as { label?: unknown }).label === "string" && typeof (f as { value?: unknown }).value === "string"))
        .map((f) => ({ label: f.label, value: f.value }))
    : [];
  if (!str(instructionsRaw.reference) || !str(instructionsRaw.amount) || !str(instructionsRaw.currency)) return null;
  return {
    reference: str(instructionsRaw.reference)!,
    amount: str(instructionsRaw.amount)!,
    currency: str(instructionsRaw.currency)!,
    fields,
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
  const instructions = normalizePublicInstructions(r.instructions);
  const reason = str(r.failure_reason);
  return {
    id,
    method,
    status: status as PaymentPhase,
    next: next as PublicPayment["next"],
    instructions,
    failureReason: status === "failed" && reason && FAILURE_REASONS.has(reason) ? (reason as FailureReason) : null,
  };
}

const payBase = (linkId: string) => `/api/pay/${encodeURIComponent(linkId)}`;

/** A pay-page failure the payer can act on: which field to fix, when the backend says. */
export class PayError extends Error {
  readonly field: string | null;
  readonly status: number;
  constructor(message: string, status = 0, field: string | null = null) {
    super(message);
    this.name = "PayError";
    this.status = status;
    this.field = field;
  }
}

const GENERIC_PAY_ERROR = "Something went wrong. Try again in a few minutes.";

async function payCall(path: string, init?: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  } catch {
    // fetch only throws when the request never got an answer.
    throw new PayError("We couldn’t reach Mboka. Check your connection and try again.");
  }
  type Envelope = { status?: string; message?: string; data?: unknown };
  let body: Envelope | null = null;
  try {
    body = (await res.json()) as Envelope;
  } catch {
    body = null;
  }
  if (!res.ok || body?.status !== "success") {
    if (res.status === 429) throw new PayError("Too many tries. Wait a minute, then try again.", 429);
    const data = body?.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : null;
    const field = typeof data?.field === "string" ? data.field : null;
    throw new PayError(body?.message || GENERIC_PAY_ERROR, res.status, field);
  }
  return body.data;
}

function orFail<T>(value: T | null): T {
  if (value === null) throw new PayError(GENERIC_PAY_ERROR);
  return value;
}

export type PublicEstimate = {
  payAmount: string;
  payCurrency: string;
  receiveAmount: string;
  receiveCurrency: string;
  /** Pay currency per one unit of the link currency; null when nothing is converted. */
  rate: string | null;
  /** Null when the fee is only known once the payer's details are in. */
  fee: string | null;
  /** False when the binding amount is locked later. */
  exact: boolean;
};

export function normalizeEstimate(raw: unknown): PublicEstimate | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const payAmount = str(r.pay_amount);
  const payCurrency = str(r.pay_currency);
  const receiveAmount = str(r.receive_amount);
  const receiveCurrency = str(r.receive_currency);
  if (!payAmount || !payCurrency || !receiveAmount || !receiveCurrency) return null;
  if (!Number.isFinite(Number(payAmount)) || !Number.isFinite(Number(receiveAmount))) return null;
  return { payAmount, payCurrency, receiveAmount, receiveCurrency, rate: str(r.rate), fee: str(r.fee), exact: r.exact === true };
}

export const publicPayApi = {
  async link(linkId: string): Promise<PublicLink> {
    return orFail(normalizePublicLink(await payCall(payBase(linkId))));
  },
  async start(
    linkId: string,
    body: {
      method: string;
      payer: { name: string; email?: string; phone?: string; channel?: string };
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
  async instructions(linkId: string, paymentId: string): Promise<PublicInstructions> {
    return orFail(normalizePublicInstructions(await payCall(`${payBase(linkId)}/payments/${encodeURIComponent(paymentId)}/instructions`)));
  },
  async estimate(
    linkId: string,
    body: { method: string; pay_currency: string; country_code?: string; amount?: string; side?: "receive" | "pay" },
  ): Promise<PublicEstimate> {
    return orFail(normalizeEstimate(await payCall(`${payBase(linkId)}/estimate`, { method: "POST", body: JSON.stringify(body) })));
  },
  async collectNetworks(linkId: string, countryCode: string, method: string = COLLECT_METHOD): Promise<CollectNetworks> {
    const data = await payCall(
      `${payBase(linkId)}/collect/networks?country_code=${encodeURIComponent(countryCode)}&method=${encodeURIComponent(method)}`,
    );
    return orFail(normalizeCollectNetworks(data));
  },
  async collectQuote(
    linkId: string,
    body: {
      method: string;
      country_code: string;
      network_id: string;
      phone: string;
      payer: { name: string; email: string };
      identity: { dob: string; id_type: string; id_number: string; address: string; additional_id_number?: string };
      amount?: string;
    },
  ): Promise<PublicQuote> {
    return readQuote(await payCall(`${payBase(linkId)}/collect/quotes`, { method: "POST", body: JSON.stringify(body) }));
  },
  checkoutHref(linkId: string, paymentId: string): string {
    return `${payBase(linkId)}/payments/${encodeURIComponent(paymentId)}/checkout`;
  },
  async quote(
    linkId: string,
    body: { pay_currency: string; method: string; amount?: string },
  ): Promise<PublicQuote> {
    return readQuote(await payCall(`${payBase(linkId)}/quotes`, { method: "POST", body: JSON.stringify(body) }));
  },
};

export type PublicQuote = {
  quote_id: string;
  pay_amount: string;
  pay_currency: string;
  receive_amount: string;
  receive_currency: string;
  expires_at: string;
  rate: string | null;
};

function readQuote(raw: unknown): PublicQuote {
  {
    const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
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
  }
}
