import { apiEnvelope } from "@/lib/apiClient";
import { isAllowlistedStellarStable } from "@/lib/config/stellarFeatures";
import { formatAccountBalance, pickAvailableBalance } from "@/lib/services/balances";

/** `GET /v1/entities` row (local ProviderEntity projection). */
export type ProviderEntity = {
  id: string;
  customer_ref: string | null;
  entity_type: string | null;
  status: string | null;
};

/**
 * Partner account shape is forward-compatible — ids and fields arrive under
 * several spellings depending on the aggregator version. Normalize to what
 * Phase 4 sends need: a ready USDC stablecoin account on Base, Polygon, or Stellar.
 */
export type FinancialAccount = {
  id: string;
  entityId: string;
  assetType: string;
  currency: string;
  network: string;
  status: string;
  /** Name the customer gave the account, when it has one. */
  displayName?: string | null;
  /** On-chain deposit address when the partner returns one. */
  walletAddress?: string | null;
  /** Partner chain warning from deposit-instructions / account payload. */
  chainDisclaimer?: string | null;
  /** Hosted checkout URL when the provider returns one (often null). */
  checkoutUrl?: string | null;
  /** Live balance when the partner includes it on list/get. */
  balance?: {
    available?: string | null;
    current?: string | null;
    currency?: string | null;
  } | null;
};

const READY = new Set(["active", "ready", "open", "opened"]);
const SEND_PARTNER_NETWORKS = new Set(["Base", "Polygon", "Stellar"]);
const OPENABLE_STABLECOINS = new Set(["USDC", "USDT", "EURC"]);

/** Body for `POST /v1/entities/{id}/accounts` (`AccountOpenIn`). */
export type AccountOpenPayload = {
  asset_type: "fiat" | "stablecoin";
  currency: string;
  network?: string | null;
  display_name?: string | null;
  /** Mboka-only: the user accepted the monthly fee shown (see `feeConsentFields`). */
  fee_acknowledged?: true;
  fee_schedule_version?: string;
};

export const entitiesApi = {
  list: () => apiEnvelope<ProviderEntity[]>("GET", "/v1/entities"),
  listAccounts: (entityId: string) =>
    apiEnvelope<unknown>("GET", `/v1/entities/${encodeURIComponent(entityId)}/accounts`),
  depositInstructions: (entityId: string, accountId: string) =>
    apiEnvelope<unknown>(
      "GET",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/deposit-instructions`,
    ),
  /** Dest discovery for USDC Send — empty when Collect is disabled upstream. */
  collectSupportedChains: () =>
    apiEnvelope<unknown>("GET", "/v1/collect/cctp/supported-chains"),
  /** Worker transfer rows, including the real event time (not the Mboka sync clock). */
  listCollectCctpTransfers: (entityId: string, accountId: string) =>
    apiEnvelope<unknown>(
      "GET",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}/collect/cctp/transfers`,
    ),
  openAccount: (entityId: string, payload: AccountOpenPayload) =>
    apiEnvelope<unknown>(
      "POST",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts`,
      payload,
    ),
  /** Hard-delete — the partner rail has no "block, keep listed" state. */
  deleteAccount: (entityId: string, accountId: string) =>
    apiEnvelope<unknown>(
      "DELETE",
      `/v1/entities/${encodeURIComponent(entityId)}/accounts/${encodeURIComponent(accountId)}`,
    ),
};

/** First linked partner entity, or a clear error when KYB/entity onboarding is incomplete. */
export async function resolvePrimaryEntityId(): Promise<string> {
  const entities = await entitiesApi.list();
  const id = Array.isArray(entities)
    ? entities.map((e) => e?.id?.trim()).find((value): value is string => Boolean(value))
    : undefined;
  if (!id) {
    throw new Error(
      "No partner entity linked — complete business verification before opening stablecoin accounts.",
    );
  }
  return id;
}

/**
 * Build a Phase 4–compatible open-account body from Create Account UI values.
 * UI network codes are `BASE` / `POLYGON`; partner expects `Base` / `Polygon`.
 * USDC: Base / Polygon / Stellar. Additional Stellar-only stables can be
 * allowlisted for staged rollout without changing Base / Polygon support.
 */
export function buildStablecoinOpenPayload(input: {
  currency: string;
  network: string;
  displayName: string;
}): AccountOpenPayload {
  const currency = input.currency.trim().toUpperCase();
  if (!OPENABLE_STABLECOINS.has(currency)) {
    throw new Error("Only supported stablecoin accounts can be opened.");
  }
  const network = toPartnerNetwork(input.network);
  if (network !== "Base" && network !== "Polygon" && network !== "Stellar") {
    throw new Error("Choose Base, Polygon, or Stellar.");
  }
  if (network === "Stellar") {
    if (currency === "USDC" || isAllowlistedStellarStable(currency)) {
      return {
        asset_type: "stablecoin",
        currency,
        network,
        display_name: input.displayName.trim() || null,
      };
    }
    throw new Error(`${currency} is not available on Stellar yet.`);
  }
  if (currency !== "USDC" && currency !== "USDT") {
    throw new Error(`${currency} is only available on Stellar.`);
  }
  return {
    asset_type: "stablecoin",
    currency,
    network,
    display_name: input.displayName.trim() || null,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Keep a partner balance amount only when it parses to a finite number.
 * `String(...)` alone would turn `NaN`, `Infinity`, or `"n/a"` into a string
 * that formatting passes straight through to the UI as a balance.
 */
function toBalanceAmount(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value).trim();
  if (!raw) return null;
  return Number.isFinite(Number(raw.replace(/,/g, ""))) ? raw : null;
}

/** Pull an accounts array out of common partner list envelopes. */
export function extractAccountRows(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) {
    return raw.filter((row): row is Record<string, unknown> => asRecord(row) !== null);
  }
  const obj = asRecord(raw);
  if (!obj) return [];
  for (const key of ["accounts", "items", "data"] as const) {
    const nested = obj[key];
    if (Array.isArray(nested)) {
      return nested.filter((row): row is Record<string, unknown> => asRecord(row) !== null);
    }
    const nestedObj = asRecord(nested);
    if (nestedObj && Array.isArray(nestedObj.accounts)) {
      return nestedObj.accounts.filter(
        (row): row is Record<string, unknown> => asRecord(row) !== null,
      );
    }
  }
  // Single-account payload.
  if (obj.id || obj.account_id) return [obj];
  return [];
}

export function normalizeNetworkKey(network: string | null | undefined): string {
  return (network || "").trim().toLowerCase();
}

export type PartnerNetwork =
  | "Base"
  | "Polygon"
  | "Stellar"
  | "Ethereum"
  | "Optimism"
  | "Arbitrum"
  | "Arc";

/** Partner / UI spelling → display label. Known rails get canonical names; others keep API casing. */
export function toPartnerNetwork(network: string): PartnerNetwork | null {
  const key = normalizeNetworkKey(network);
  if (key === "base") return "Base";
  if (key === "polygon") return "Polygon";
  if (key === "ethereum" || key === "eth") return "Ethereum";
  if (key === "optimism" || key === "op") return "Optimism";
  if (key === "arbitrum" || key === "arb") return "Arbitrum";
  if (key === "arc") return "Arc";
  if (key === "stellar" || key === "stellar_testnet" || key === "stellar_public") {
    return "Stellar";
  }
  return null;
}

/** Testnet vs public when known; `null` for a generic `stellar` UI key. */
export function stellarEnvironment(network: string): "testnet" | "public" | null {
  if (toPartnerNetwork(network) !== "Stellar") return null;
  const key = normalizeNetworkKey(network);
  if (key.includes("testnet")) return "testnet";
  if (key.includes("public") || key.includes("mainnet") || key.includes("pubnet")) {
    return "public";
  }
  return null;
}

/**
 * Network string to send on quotes / account-sends — keeps stellar_testnet
 * vs stellar_public instead of collapsing both to `"Stellar"`.
 */
export function toAssetNetwork(network: string): string {
  const key = normalizeNetworkKey(network);
  if (key === "stellar_testnet") return "stellar_testnet";
  if (key === "stellar_public") return "stellar_public";
  return toPartnerNetwork(network) ?? network.trim();
}

/** UI chip vs account rail. Generic `stellar` matches any Stellar env. */
export function networksCompatible(accountNetwork: string, selectorKey: string): boolean {
  const want = toPartnerNetwork(selectorKey) ?? normalizeNetworkKey(selectorKey);
  const got = toPartnerNetwork(accountNetwork) ?? normalizeNetworkKey(accountNetwork);
  if (!want || got !== want) return false;
  const wantEnv = stellarEnvironment(selectorKey);
  const gotEnv = stellarEnvironment(accountNetwork);
  if (wantEnv && gotEnv && wantEnv !== gotEnv) return false;
  return true;
}

/** Dynamic network label for UX — never hardcode a chain the backend didn't return. */
export function formatNetworkLabel(network: string | null | undefined): string {
  const raw = (network || "").trim();
  if (!raw) return "—";
  return toPartnerNetwork(raw) ?? raw;
}

/**
 * Slot keys (`USDC:BASE`, `USDT:POLYGON`) already held as listed stablecoin
 * accounts for create uniqueness. One account per currency × network.
 */
export function occupiedStablecoinSlots(
  accounts: FinancialAccount[],
): Set<string> {
  const occupied = new Set<string>();
  for (const account of accounts) {
    if (account.assetType.toLowerCase() !== "stablecoin") continue;
    const currency = account.currency.trim().toUpperCase();
    if (!currency) continue;
    const partner = toPartnerNetwork(account.network);
    if (partner) occupied.add(`${currency}:${partner.toUpperCase()}`);
  }
  return occupied;
}

/**
 * UI network codes already held for a given currency (`USDC` default).
 * Pass `currency` when creating USDT so USDC rails do not block the same chain.
 */
export function occupiedStablecoinNetworkCodes(
  accounts: FinancialAccount[],
  currency: string = "USDC",
): Set<string> {
  const want = currency.trim().toUpperCase() || "USDC";
  const occupied = new Set<string>();
  for (const slot of occupiedStablecoinSlots(accounts)) {
    const [slotCurrency, network] = slot.split(":");
    if (slotCurrency === want && network) occupied.add(network);
  }
  return occupied;
}

export function isStablecoinNetworkOccupied(
  accounts: FinancialAccount[],
  networkCode: string,
  currency: string = "USDC",
): boolean {
  const partner = toPartnerNetwork(networkCode);
  if (!partner) return false;
  return occupiedStablecoinNetworkCodes(accounts, currency).has(partner.toUpperCase());
}

export function isReadyStatus(status: string | null | undefined): boolean {
  return READY.has((status || "").trim().toLowerCase());
}

export function isClosedStatus(status: string | null | undefined): boolean {
  const key = (status || "").trim().toLowerCase();
  return key === "closed" || key === "blocked";
}

/** Status pill tone for wallet cards / account detail. */
export function stablecoinStatusTone(
  status: string | null | undefined,
): "active" | "pending" | "unavailable" {
  if (isReadyStatus(status)) return "active";
  if (isClosedStatus(status)) return "unavailable";
  const key = (status || "").trim().toLowerCase();
  if (key.includes("fail") || key === "unavailable") return "unavailable";
  return "pending";
}

/** Accept only http(s) checkout links — reject javascript:/data:/PSP hosts. */
export function toHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    // White-label: never surface Nuvion (or other PSP) hosted checkout to merchants.
    if (host === "nuvion.dev" || host.endsWith(".nuvion.dev") || host.includes("nuvion.")) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

export function normalizeFinancialAccount(
  row: Record<string, unknown>,
  entityId: string,
): FinancialAccount | null {
  const account = asRecord(row.account) ?? row;
  const id = String(account.id ?? account.account_id ?? "").trim();
  if (!id) return null;
  const assetType = String(account.asset_type ?? account.assetType ?? "").trim();
  const currency = String(account.currency ?? "").trim().toUpperCase();
  const network = String(account.network ?? "").trim();
  const status = String(account.status ?? account.provider_status ?? "").trim();
  const walletRaw = account.wallet_address ?? account.walletAddress ?? account.address;
  const walletAddress =
    typeof walletRaw === "string" && walletRaw.trim() ? walletRaw.trim() : null;
  const disclaimerRaw = account.chain_disclaimer ?? account.chainDisclaimer;
  const chainDisclaimer =
    typeof disclaimerRaw === "string" && disclaimerRaw.trim() ? disclaimerRaw.trim() : null;
  const checkoutUrl = toHttpUrl(account.checkout_url ?? account.checkoutUrl);
  const balanceRaw = asRecord(account.balance);
  const balance = balanceRaw
    ? {
        available: toBalanceAmount(balanceRaw.available),
        current: toBalanceAmount(balanceRaw.current),
        currency:
          typeof balanceRaw.currency === "string" && balanceRaw.currency.trim()
            ? balanceRaw.currency.trim().toUpperCase()
            : currency || null,
      }
    : null;
  return {
    id,
    entityId,
    assetType,
    currency,
    network,
    status,
    walletAddress,
    chainDisclaimer,
    checkoutUrl,
    balance,
  };
}

/** Any stablecoin rail returned by the API (for wallets list / fund UX). */
export function isListedStablecoinAccount(account: FinancialAccount): boolean {
  return account.assetType.toLowerCase() === "stablecoin" && Boolean(account.currency);
}

export function isCloseableStablecoinAccount(account: FinancialAccount): boolean {
  return isListedStablecoinAccount(account);
}

/** Ready stablecoin rails with a deposit address — fundable via on-chain transfer. */
export function isFundableStablecoinAccount(account: FinancialAccount): boolean {
  return (
    isListedStablecoinAccount(account) &&
    isReadyStatus(account.status) &&
    Boolean(account.walletAddress?.trim())
  );
}

/**
 * Stellar is USDC's only home wallet — a legacy USDC account on Base/Polygon
 * is a leftover from before consolidation, not a wallet to list, fund, or
 * send from. Those networks remain valid CCTP bridge destinations elsewhere;
 * they're just not their own account here.
 */
export function isLegacyNonStellarUsdcAccount(account: FinancialAccount): boolean {
  return (
    account.currency.trim().toUpperCase() === "USDC" &&
    toPartnerNetwork(account.network) !== "Stellar"
  );
}

/** Listed stablecoin accounts, with legacy non-Stellar USDC filtered out. */
export function visibleStablecoinAccounts(
  accounts: FinancialAccount[],
): FinancialAccount[] {
  return accounts.filter(
    (a) => !isLegacyNonStellarUsdcAccount(a) && !isClosedStatus(a.status),
  );
}

/**
 * Phase 4 sendable: ready USDC on Base/Polygon/Stellar, or ready USDT on
 * Base/Polygon (Stellar has no USDT rail).
 */
export function isSendableStablecoinAccount(account: FinancialAccount): boolean {
  if (!isListedStablecoinAccount(account)) return false;
  const currency = account.currency.trim().toUpperCase();
  const partner = toPartnerNetwork(account.network);
  if (!partner || !SEND_PARTNER_NETWORKS.has(partner)) return false;
  if (currency === "USDC") {
    return !isLegacyNonStellarUsdcAccount(account) && isReadyStatus(account.status);
  }
  if (currency === "USDT") {
    if (partner === "Stellar") return false;
    return isReadyStatus(account.status);
  }
  return false;
}

async function collectStablecoinAccounts(
  predicate: (account: FinancialAccount) => boolean,
): Promise<FinancialAccount[]> {
  const entities = await entitiesApi.list();
  if (!Array.isArray(entities) || entities.length === 0) return [];

  // Fan out per-entity account lists in parallel — sequential awaits were the
  // main post-login waterfall for stablecoin cards (1 + N round trips).
  const perEntity = await Promise.all(
    entities.map(async (entity) => {
      if (!entity?.id) return [] as FinancialAccount[];
      const raw = await entitiesApi.listAccounts(entity.id);
      const accounts: FinancialAccount[] = [];
      for (const row of extractAccountRows(raw)) {
        const account = normalizeFinancialAccount(row, entity.id);
        if (!account || !predicate(account)) continue;
        accounts.push(account);
      }
      return accounts;
    }),
  );

  const found: FinancialAccount[] = [];
  const seen = new Set<string>();
  for (const accounts of perEntity) {
    for (const account of accounts) {
      if (seen.has(account.id)) continue;
      seen.add(account.id);
      found.push(account);
    }
  }
  return found;
}

/**
 * Resolve every sendable stablecoin account for the authenticated principal by
 * walking `GET /v1/entities` → `GET /v1/entities/{id}/accounts`.
 */
export async function listSendableStablecoinAccounts(): Promise<FinancialAccount[]> {
  return collectStablecoinAccounts(isSendableStablecoinAccount);
}

/**
 * All partner stablecoin accounts for the Accounts / fund surfaces
 * (includes pending; any asset/network the API returns).
 */
export async function listStablecoinAccounts(): Promise<FinancialAccount[]> {
  return collectStablecoinAccounts(isListedStablecoinAccount);
}

/** Ready stablecoin accounts that expose a deposit wallet address. */
export async function listFundableStablecoinAccounts(): Promise<FinancialAccount[]> {
  return collectStablecoinAccounts(isFundableStablecoinAccount);
}

export function describeStablecoinAccountStatus(status: string | null | undefined): string {
  if (!status) return "Unknown";
  const key = status.trim().toLowerCase();
  if (READY.has(key)) return "Active";
  if (key === "pending" || key === "processing" || key === "opening") return "Pending";
  if (key === "closed" || key === "blocked") return "Closed";
  if (key === "failed" || key === "unavailable") return "Unavailable";
  return status;
}

/** Card/detail rows for a partner stablecoin account. */
export function buildStablecoinAccountDetailRows(
  account: FinancialAccount,
): { label: string; value: string; copyValue?: string }[] {
  const rows: { label: string; value: string; copyValue?: string }[] = [
    { label: "Asset", value: account.currency },
    {
      label: "Network",
      value: formatNetworkLabel(account.network),
    },
    {
      label: "Status",
      value: describeStablecoinAccountStatus(account.status),
    },
  ];
  // Shared helpers, so this row matches the formatting used on account cards.
  if (pickAvailableBalance(account.balance)) {
    rows.push({
      label: "Available balance",
      value: `${formatAccountBalance(account.balance)} ${account.balance?.currency || account.currency}`,
    });
  }
  if (account.walletAddress) {
    rows.push({
      label: "Deposit address",
      value: account.walletAddress,
      copyValue: account.walletAddress,
    });
  }
  if (account.id) {
    rows.push({ label: "Account ID", value: account.id, copyValue: account.id });
  }
  return rows;
}

/**
 * Build UX rails for the Fund-via-stablecoin flow from API accounts.
 * One entry per fundable (ready + wallet) account — asset/network come from backend.
 */
export function buildFundStablecoinRails(
  accounts: FinancialAccount[],
): FundStablecoinRail[] {
  return accounts.filter(isFundableStablecoinAccount).map((account) => {
    const networkLabel = formatNetworkLabel(account.network);
    return {
      id: account.id,
      currency: account.currency,
      network: account.network,
      networkLabel,
      walletAddress: account.walletAddress!.trim(),
      chainDisclaimer:
        account.chainDisclaimer ||
        `Send only ${account.currency} on ${networkLabel}. Funds sent on the wrong network may be lost.`,
      checkoutUrl: account.checkoutUrl ?? null,
    };
  });
}

export type FundStablecoinRail = {
  id: string;
  currency: string;
  network: string;
  networkLabel: string;
  walletAddress: string;
  chainDisclaimer: string;
  checkoutUrl: string | null;
};

/**
 * Pick the account matching the UI chain key (`base` / `polygon` / `stellar`).
 * When `currency` is set, also require that asset (USDC / USDT).
 */
export function accountForNetwork(
  accounts: FinancialAccount[],
  networkKey: string,
  currency?: string | null,
): FinancialAccount | undefined {
  const want = (currency || "").trim().toUpperCase();
  return accounts.find((a) => {
    if (!networksCompatible(a.network, networkKey)) return false;
    if (want && a.currency.trim().toUpperCase() !== want) return false;
    return true;
  });
}

/** UI deposit-network key from a partner/API network spelling. */
export function toUiNetworkKey(network: string | null | undefined): string {
  const partner = toPartnerNetwork(network || "");
  return partner ? partner.toLowerCase() : normalizeNetworkKey(network);
}
