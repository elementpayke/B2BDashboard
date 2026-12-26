import { apiEnvelope } from "@/lib/apiClient";
import { newIdempotencyKey } from "@/lib/services/orders";
import { isPendingButUsable, type DepositAccount } from "@/lib/services/depositAccounts";
import {
  entitiesApi,
  extractAccountRows,
  isReadyStatus,
  normalizeFinancialAccount,
  type ProviderEntity,
} from "@/lib/services/entities";
import { formatAccountBalance } from "@/lib/services/balances";

/**
 * Card issuing — every card is linked to an **active fiat USD** funding account
 * (`POST /v1/entities/{entity_id}/accounts/{account_id}/cards`).
 * PAN/CVV appear on create and on explicit
 * `GET …/cards/{card_id}/credentials` reveal — never on list/GET.
 */

/** Partner cardholder phone: E.164 (`+` + country + subscriber). */
export const CARD_E164_RE = /^\+[1-9]\d{6,14}$/;

export type IssuedCard = {
  id: string;
  account_id: string;
  entity_id: string;
  type: string;
  status: string;
  provider_ready?: boolean | null;
  reference?: string | null;
  card_name?: string | null;
  currency: string;
  last_four?: string | null;
  expiration_month?: string | null;
  expiration_year?: string | null;
  number?: string | null;
  cvv?: string | null;
  /** visa | mastercard | amex | discover — from partner or BIN */
  brand?: string | null;
  created_at?: string | null;
};

export type IssuedCardsList = {
  account_id: string;
  entity_id: string;
  cards: IssuedCard[];
};

/** Per-card timestamps for SSE `card.status` patches (ms since epoch). */
const issuedCardLivePatchAt = new Map<string, number>();

/** Record that live SSE updated this card's status / provider_ready. */
export function noteIssuedCardLivePatch(cardId: string, atMs = Date.now()): void {
  const id = String(cardId || "").trim();
  if (!id) return;
  issuedCardLivePatchAt.set(id, atMs);
}

/** Test helper — clear live patch markers between cases. */
export function clearIssuedCardLivePatches(): void {
  issuedCardLivePatchAt.clear();
}

/**
 * Merge a polled card list with cache without locking in stale SSE state.
 * Server membership wins (dropped cards stay dropped). Live status/provider_ready
 * wins only when an SSE patch landed at/after this fetch started.
 */
export function reconcileIssuedCardsList(
  fetched: IssuedCardsList,
  live: IssuedCardsList | undefined,
  fetchStartedAt: number,
): IssuedCardsList {
  const liveById = new Map((live?.cards ?? []).map((card) => [card.id, card]));
  const cards = fetched.cards.map((base) => {
    const patchedAt = issuedCardLivePatchAt.get(base.id);
    if (patchedAt == null || patchedAt < fetchStartedAt) return base;
    const liveCard = liveById.get(base.id);
    if (!liveCard) return base;
    return {
      ...base,
      ...(liveCard.status ? { status: liveCard.status } : {}),
      ...(liveCard.provider_ready !== undefined
        ? { provider_ready: liveCard.provider_ready }
        : {}),
    };
  });

  const fetchedIds = new Set(fetched.cards.map((card) => card.id));
  for (const [cardId, patchedAt] of [...issuedCardLivePatchAt.entries()]) {
    if (!fetchedIds.has(cardId) || patchedAt < fetchStartedAt) {
      issuedCardLivePatchAt.delete(cardId);
    }
  }

  return { ...fetched, cards };
}

export type CardBrand = "visa" | "mastercard" | "amex" | "discover" | "unknown";

export type CardholderIn = {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
};

export type CardCreateIn = {
  type: "virtual" | "disposable";
  reference: string;
  card_name: string;
  cardholder: CardholderIn;
  expiration_month?: string;
  expiration_year?: string;
};

export type UsdFundingAccount = {
  entityId: string;
  accountId: string;
  currency: "USD";
  balanceLabel: string;
  status: string;
  /** Optional IBAN / account mask for UX (never invent). */
  accountMask?: string | null;
};

export function isValidCardE164(phone: string): boolean {
  return CARD_E164_RE.test(phone.trim());
}

export function isValidCardholderEmail(email: string): boolean {
  const value = email.trim();
  return value.length >= 3 && value.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isActiveUsdFundingAccount(
  account: Pick<DepositAccount, "id" | "currency" | "status" | "internal_account_number">,
): boolean {
  return (
    Boolean(account.id) &&
    account.currency.toUpperCase() === "USD" &&
    (account.status === "active" || isReadyStatus(account.status) || isPendingButUsable(account))
  );
}

/**
 * Same rule for a raw entity-account row: ready, or pending but already open
 * at the banking partner (it carries its internal account number). Cards spend
 * from the balance, so they don't need the bank details.
 */
function rowCanFundCards(row: unknown, status: string): boolean {
  if (isReadyStatus(status)) return true;
  const number =
    row && typeof row === "object"
      ? (row as Record<string, unknown>).internal_account_number
      : null;
  return isPendingButUsable({
    status: status as DepositAccount["status"],
    internal_account_number: typeof number === "string" ? number : null,
  });
}

function maskIban(iban: string | null | undefined): string | null {
  if (!iban) return null;
  const compact = iban.replace(/\s+/g, "").toUpperCase();
  if (compact.length < 8) return compact;
  return `${compact.slice(0, 4)} ···· ${compact.slice(-4)}`;
}

/** Prefer IBAN/deposit USD row; fall back to entity fiat USD FinancialAccount. */
export async function resolveUsdFundingAccount(params: {
  depositAccounts: DepositAccount[];
  entities?: ProviderEntity[];
}): Promise<UsdFundingAccount | null> {
  const depositUsd = params.depositAccounts.find(isActiveUsdFundingAccount);
  const entities =
    params.entities ??
    (await entitiesApi.list().catch(() => [] as ProviderEntity[]));

  if (depositUsd?.id) {
    const accountId = String(depositUsd.id);
    if (depositUsd.entity_id) {
      return {
        entityId: String(depositUsd.entity_id),
        accountId,
        currency: "USD",
        balanceLabel: formatAccountBalance(depositUsd.balance),
        status: depositUsd.status,
        accountMask: maskIban(depositUsd.iban),
      };
    }
    // Prefer the entity that actually owns this account id.
    for (const entity of entities) {
      if (!entity?.id) continue;
      try {
        const raw = await entitiesApi.listAccounts(entity.id);
        const owns = extractAccountRows(raw).some((row) => {
          const account = normalizeFinancialAccount(row, entity.id);
          return account?.id === accountId && account.currency === "USD";
        });
        if (owns) {
          return {
            entityId: String(entity.id),
            accountId,
            currency: "USD",
            balanceLabel: formatAccountBalance(depositUsd.balance),
            status: depositUsd.status,
            accountMask: maskIban(depositUsd.iban),
          };
        }
      } catch {
        // try next entity
      }
    }
    // No fallback to entities[0]: `DepositAccount` carries no entity id, and
    // the card endpoint nests accountId under entityId. Pairing the account
    // with an unverified entity would issue against the wrong pair (or fail
    // upstream). Fall through to the scan below instead.
  }

  for (const entity of entities) {
    if (!entity?.id) continue;
    let raw: unknown;
    try {
      raw = await entitiesApi.listAccounts(entity.id);
    } catch {
      // One unreachable entity must not hide a valid USD account on a later one.
      continue;
    }
    for (const row of extractAccountRows(raw)) {
      const account = normalizeFinancialAccount(row, entity.id);
      if (!account) continue;
      if (account.currency !== "USD") continue;
      if (account.assetType.toLowerCase() === "stablecoin") continue;
      if (!rowCanFundCards(row, account.status)) continue;
      return {
        entityId: String(entity.id),
        accountId: account.id,
        currency: "USD",
        balanceLabel: formatAccountBalance(account.balance),
        status: account.status,
        accountMask: null,
      };
    }
  }
  return null;
}

/**
 * Every active fiat USD account a card can be issued on. The first entry is
 * the same account `resolveUsdFundingAccount` picks, so existing single-account
 * behaviour is unchanged; any further USD accounts follow.
 */
export async function resolveUsdFundingAccounts(params: {
  depositAccounts: DepositAccount[];
  entities?: ProviderEntity[];
}): Promise<UsdFundingAccount[]> {
  const entities =
    params.entities ??
    (await entitiesApi.list().catch(() => [] as ProviderEntity[]));
  const scanned = entities.filter((entity) => entity?.id);
  // Scan every entity in parallel with the primary lookup — one slow entity
  // must not hold up the Cards page.
  const [primary, accountLists] = await Promise.all([
    resolveUsdFundingAccount({ ...params, entities }),
    Promise.all(scanned.map((entity) => entitiesApi.listAccounts(entity.id).catch(() => null))),
  ]);
  const out: UsdFundingAccount[] = primary ? [primary] : [];
  // Keyed by account id alone: `GET /v1/entities` can list the same business
  // under two ids (numeric and `pcus_…`), and only one pairing works for cards.
  const seen = new Set(out.map((a) => a.accountId));
  for (const [index, entity] of scanned.entries()) {
    const raw = accountLists[index];
    if (raw == null) continue;
    for (const row of extractAccountRows(raw)) {
      const account = normalizeFinancialAccount(row, entity.id);
      if (!account) continue;
      if (account.currency !== "USD") continue;
      if (account.assetType.toLowerCase() === "stablecoin") continue;
      if (!rowCanFundCards(row, account.status)) continue;
      if (seen.has(account.id)) continue;
      seen.add(account.id);
      const deposit = params.depositAccounts.find((d) => String(d.id) === account.id);
      out.push({
        entityId: String(entity.id),
        accountId: account.id,
        currency: "USD",
        balanceLabel: formatAccountBalance(deposit?.balance ?? account.balance),
        status: account.status,
        accountMask: maskIban(deposit?.iban),
      });
    }
  }
  return out;
}

/** One-line label for the "Funded from" picker. */
export function describeUsdFundingOption(funding: UsdFundingAccount): string {
  const available =
    funding.balanceLabel !== "—" ? `$${funding.balanceLabel} available` : "balance unavailable";
  const name = funding.accountMask ? `USD ${funding.accountMask}` : `USD account #${funding.accountId}`;
  return `${name} · ${available}`;
}

export function describeUsdFunding(funding: UsdFundingAccount | null): string {
  if (!funding) {
    return "Cards spend from your active USD deposit account balance.";
  }
  const available =
    funding.balanceLabel !== "—" ? `$${funding.balanceLabel}` : "—";
  const mask = funding.accountMask ? ` · ${funding.accountMask}` : "";
  return `Linked to active USD${mask} · available ${available}`;
}

export function describeUsdFundingIssueNote(funding: UsdFundingAccount): string {
  const available =
    funding.balanceLabel !== "—" ? `$${funding.balanceLabel}` : "—";
  return `Purchases are paid straight from this USD account (${available} available). There's no separate card balance to top up.`;
}

/** Copy for the card-type choice in the create modal. */
export const CARD_TYPE_COPY = {
  virtual: { title: "Virtual", desc: "Reusable, for recurring bills" },
  disposable: { title: "Disposable", desc: "For trials and one-off buys" },
} as const;

/**
 * Disposable cards need an expiry (Mboka + Aggregator + provider all require
 * it), but the person shouldn't have to pick one: we always issue with
 * `defaultDisposableExpiry()` and just say when it ends, e.g. "Feb 2027".
 */
export function formatCardExpiryMonth(expiry: CardExpiry): string {
  const d = new Date(Number(expiry.year), Number(expiry.month) - 1, 1);
  return d.toLocaleString("en-US", { month: "short", year: "numeric" });
}

/** Name used when the person leaves "Card name" empty. */
export function defaultCardName(type: "virtual" | "disposable"): string {
  return type === "disposable" ? "Disposable card" : "Virtual card";
}

/** A card the provider never issued (no PAN, cannot spend) — safe to remove. */
export function isCardRemovable(card: { status?: string | null }): boolean {
  return (card.status || "").toLowerCase() === "failed";
}

export function newCardReference(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `card-${slug || "virtual"}-${newIdempotencyKey().slice(0, 8)}`;
}

export function describeCardStatus(status: string | null | undefined): string {
  const key = (status || "").toLowerCase();
  if (key === "active" || key === "open") return "Active";
  if (key === "frozen" || key === "blocked") return "Frozen";
  if (key === "pending") return "Pending";
  if (key === "failed") return "Failed";
  if (key === "closed" || key === "terminated" || key === "deleted") return "Closed";
  return status || "Unknown";
}

export function isCardFailedStatus(status: string | null | undefined): boolean {
  const key = (status || "").toLowerCase();
  return (
    key === "failed" ||
    key === "closed" ||
    key === "terminated" ||
    key === "deleted"
  );
}

export function isCardActionable(card: {
  status?: string | null;
  provider_ready?: boolean | null;
}): boolean {
  if (card.provider_ready === false) return false;
  return !isCardFailedStatus(card.status);
}

/** True when the card cannot spend (frozen/blocked). */
export function isCardFrozenStatus(status: string | null | undefined): boolean {
  const key = (status || "").toLowerCase();
  return key === "frozen" || key === "blocked";
}

/** Strip PAN/CVV from list/get payloads (defense in depth — never cache secrets). */
export function stripCardSecrets<T extends Partial<IssuedCard>>(card: T): T {
  return { ...card, number: null, cvv: null };
}

/** IIN/BIN → scheme. Returns unknown when digits are missing or unrecognized. */
export function detectCardBrand(pan: string | null | undefined): CardBrand {
  const digits = String(pan || "").replace(/\D/g, "");
  if (!digits) return "unknown";
  if (digits.startsWith("4")) return "visa";
  if (digits.startsWith("34") || digits.startsWith("37")) return "amex";
  const two = Number(digits.slice(0, 2));
  if (two >= 51 && two <= 55) return "mastercard";
  if (digits.length >= 4) {
    const iin = Number(digits.slice(0, 4));
    if (iin >= 2221 && iin <= 2720) return "mastercard";
    if (digits.startsWith("6011") || digits.startsWith("65")) return "discover";
  }
  return "unknown";
}

export function resolveCardBrand(card: {
  brand?: string | null;
  number?: string | null;
}): CardBrand {
  const explicit = String(card.brand || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]/g, "");
  if (explicit.includes("master") || explicit === "mc") return "mastercard";
  if (explicit.includes("visa")) return "visa";
  if (explicit.includes("amex") || explicit.includes("americanexpress")) return "amex";
  if (explicit.includes("discover")) return "discover";
  return detectCardBrand(card.number);
}

/** Masked PAN for plastic faces — never invent last-four digits. */
export function formatMaskedPan(lastFour: string | null | undefined): string {
  const digits = String(lastFour || "").replace(/\D/g, "");
  if (digits.length >= 4) return `•••• •••• •••• ${digits.slice(-4)}`;
  return "•••• •••• •••• ••••";
}

/** Group PAN digits as `4111 1111 1111 1111` for display. */
export function formatCardPan(number: string | null | undefined): string {
  const digits = String(number || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export type CardExpiry = { month: string; year: string };

/** Disposable cards need an explicit expiry; default to the month after `now`. */
export function defaultDisposableExpiry(now: Date = new Date()): CardExpiry {
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return {
    month: String(next.getMonth() + 1).padStart(2, "0"),
    year: String(next.getFullYear()),
  };
}

/** Returns an error message, or null when month/year is a valid, non-past expiry. */
export function disposableExpiryError(
  month: string,
  year: string,
  now: Date = new Date(),
): string | null {
  const mm = month.trim();
  const yyyy = year.trim();
  if (!/^\d{1,2}$/.test(mm) || Number(mm) < 1 || Number(mm) > 12) {
    return "Choose an expiry month.";
  }
  if (!/^\d{4}$/.test(yyyy)) {
    return "Choose an expiry year.";
  }
  const expiry = Number(yyyy) * 12 + (Number(mm) - 1);
  const current = now.getFullYear() * 12 + now.getMonth();
  if (expiry < current) {
    return "Expiry can’t be in the past.";
  }
  return null;
}

export function formatCardExpiry(
  month: string | null | undefined,
  year: string | null | undefined,
): string | null {
  const mm = String(month || "").trim();
  const yy = String(year || "").trim();
  if (!mm || !yy) return null;
  return `${mm}/${yy}`;
}

/** Prefill cardholder from KYB associate when present — never invent names. */
export function cardholderPrefillFromKybProfile(
  profile: Record<string, unknown> | null | undefined,
): Partial<CardholderIn> {
  if (!profile || typeof profile !== "object") return {};
  const associates = profile.associates;
  if (!Array.isArray(associates) || associates.length === 0) return {};
  const first = associates[0];
  if (!first || typeof first !== "object") return {};
  const row = first as Record<string, unknown>;
  const fullName =
    row.full_name && typeof row.full_name === "object"
      ? (row.full_name as Record<string, unknown>)
      : null;
  const firstName =
    typeof fullName?.first_name === "string" ? fullName.first_name.trim() : "";
  const lastName =
    typeof fullName?.last_name === "string" ? fullName.last_name.trim() : "";
  const phone =
    typeof row.phone_number === "string" ? row.phone_number.trim() : "";
  const email = typeof row.email === "string" ? row.email.trim() : "";
  return {
    ...(firstName ? { first_name: firstName } : {}),
    ...(lastName ? { last_name: lastName } : {}),
    ...(phone ? { phone_number: phone } : {}),
    ...(email ? { email } : {}),
  };
}

export const cardsApi = {
  async list(entityId: string, accountId: string): Promise<{
    account_id: string;
    entity_id: string;
    cards: IssuedCard[];
  }> {
    const raw = await apiEnvelope<{
      account_id: string;
      entity_id: string;
      cards: IssuedCard[];
    }>(
      "GET",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/cards`,
    );
    return {
      ...raw,
      cards: (raw.cards || []).map((card) => stripCardSecrets(card)),
    };
  },

  create(
    entityId: string,
    accountId: string,
    body: CardCreateIn,
  ): Promise<IssuedCard> {
    return apiEnvelope(
      "POST",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/cards`,
      body,
    );
  },

  async get(entityId: string, accountId: string, cardId: string): Promise<IssuedCard> {
    const card = await apiEnvelope<IssuedCard>(
      "GET",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/cards/${encodeURIComponent(cardId)}`,
    );
    return stripCardSecrets(card);
  },

  /** Explicit PAN/CVV reveal — never persist; call only on user action. */
  credentials(
    entityId: string,
    accountId: string,
    cardId: string,
  ): Promise<IssuedCard> {
    return apiEnvelope(
      "GET",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/cards/${encodeURIComponent(cardId)}/credentials`,
    );
  },

  /** Remove a card that failed to issue. The API rejects live cards. */
  remove(entityId: string, accountId: string, cardId: string): Promise<{
    id: string;
    account_id: string;
    status: string;
  }> {
    return apiEnvelope(
      "DELETE",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/cards/${encodeURIComponent(cardId)}`,
    );
  },

  async freeze(entityId: string, accountId: string, cardId: string): Promise<IssuedCard> {
    const card = await apiEnvelope<IssuedCard>(
      "POST",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/cards/${encodeURIComponent(cardId)}/freeze`,
      {},
    );
    return stripCardSecrets(card);
  },

  async unfreeze(
    entityId: string,
    accountId: string,
    cardId: string,
  ): Promise<IssuedCard> {
    const card = await apiEnvelope<IssuedCard>(
      "POST",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/cards/${encodeURIComponent(cardId)}/unfreeze`,
      {},
    );
    return stripCardSecrets(card);
  },
};
