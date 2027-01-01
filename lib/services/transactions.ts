import { QK } from "@/lib/api/queryKeys";
import type { QueryClient } from "@tanstack/react-query";
import { ApiRequestError, apiEnvelope } from "@/lib/apiClient";
import { sanitizeMerchantOrderId } from "@/lib/orders/watchedOrderIds";
import { ordersApi, type Order, type OrderAccept, type OrderStatus } from "./orders";

// Mboka-normalized status values — all 6 canonical order statuses, since a
// transaction is a read-view over merchant_orders (app/services/orders/status.py
// ALL_ORDER_STATUSES). "refunded" was missing here, which meant a refunded
// order silently fell through to the TX_STATUS_DISPLAY "Unknown" fallback.
export type TransactionStatus = "processing" | "completed" | "failed" | "refunded" | "canceled" | "frozen" | "declined";
export type TransactionDirection = "in" | "out" | "unknown";

/** Fiat-rail counterparty for receipts / transaction detail. */
export type TransactionPayment = {
  party_name?: string | null;
  account_name?: string | null;
  /** Bank account number or mobile-money MSISDN. */
  account_number?: string | null;
  account_kind?: "phone" | "bank_account" | string | null;
  method_type?: "mobile_money" | "bank" | string | null;
  network_id?: string | null;
  /** Human rail label when known (e.g. M-PESA). */
  network_name?: string | null;
};

/**
 * Merchant brand for card spend, resolved server-side from the raw acquirer
 * descriptor. Every field is independently nullable — a brand can be named
 * without a logo, so consumers must not treat `name` as implying `logo_url`.
 */
export type TransactionMerchant = {
  name: string | null;
  domain: string | null;
  logo_url: string | null;
  category: string | null;
};

/**
 * One internal hop of a payment (the USDT send that funded an OffRamp payout,
 * a conversion leg, the payout itself). Mboka folds legs into the payment's
 * row; they are shown on its receipt, never as rows of their own.
 */
export type TransactionLeg = {
  id: string | null;
  /** `stablecoin_send`, `order`, `conversion`, `payout`, `book_transfer` … */
  kind: string | null;
  status: string | null;
  amount: string | null;
  currency: string | null;
  fee_amount: string | null;
  fee_currency: string | null;
  network: string | null;
  tx_hash: string | null;
  reference: string | null;
  amount_out: string | null;
  currency_out: string | null;
  created_at: string | null;
};

export type Transaction = {
  /**
   * Merchant order id (number) or projected account-credit id (`acr_…` string)
   * when Mboka includes inbound credits in `GET /v1/transactions`.
   */
  id: number | string;
  direction: TransactionDirection;
  status: TransactionStatus;
  amount_fiat: string;
  currency: string;
  aggregator_order_id: string | null;
  external_order_id: string | null;
  wallet_address: string | null;
  provider?: string | null;
  order_type?: Order["order_type"] | null;
  crypto_currency?: string | null;
  crypto_network?: string | null;
  exchange_rate?: string | null;
  psp_transaction_id?: string | null;
  payment?: TransactionPayment | null;
  /** On-chain hash when the API returns one (Stellar / EVM). Never invented. */
  tx_hash?: string | null;
  /** Optional payment memo when present; entity funding is address-only so usually null. */
  memo?: string | null;
  /** Partner FinancialAccount id for account-scoped credits. */
  financial_account_id?: string | null;
  /** Issued-card id when this row is a card spend/authorization. */
  card_id?: string | null;
  /** Resolved merchant brand for card spend; null until (or unless) matched. */
  merchant?: TransactionMerchant | null;
  /** Credit/event source (e.g. `stellar_payment`, `account.credited`, `cctp_transfer`). */
  source?: string | null;
  /** Collect worker stage (`detected`, `attesting`, `minting`, `completed`). */
  stage?: string | null;
  source_chain?: string | null;
  source_tx_hash?: string | null;
  burn_tx_hash?: string | null;
  mint_tx_hash?: string | null;
  /**
   * Partner-facing fee when known (Circle on Collect, ElementPay / upstream
   * applicable_fee on account-ledger rows), in `fee_currency`.
   */
  fee_amount?: string | null;
  fee_currency?: string | null;
  /** Fee lifecycle for account-ledger rows, e.g. `final` / `pending_confirm`. */
  fee_status?: string | null;
  /** EURC/USDT sold when this row is a Collect swap; KES etc. on a fiat deposit. */
  source_currency?: string | null;
  /**
   * Fiat-account deposit rows (`source: africa_fund_orchestration`): one row
   * for "mobile money → EUR" carrying each leg. `stage` is
   * `paying` / `converting` / `settled` / `failed`.
   */
  route?: "direct" | "bridged" | null;
  merchant_order_id?: number | null;
  source_amount?: string | null;
  stable_amount?: string | null;
  stable_currency?: string | null;
  destination_amount?: string | null;
  destination_currency?: string | null;
  /** Unified send (`snd_…`) this row stands for, when it is one. */
  send_id?: string | null;
  /**
   * Internal hops folded into this row. When present, `amount_fiat` /
   * `currency` are what left the account and `destination_*` what the
   * recipient was paid.
   */
  legs?: TransactionLeg[] | null;
  created_at: string;
  updated_at: string;
};

export type TransactionList = {
  items: Transaction[];
  total: number;
};

// A server-filtered/paginated page, sourced from `GET /v1/orders` (see
// mapOrderToTransaction below) rather than `GET /v1/transactions`, which
// accepts no query params. Mirrors OrderList's shape so callers can tell
// how far into the full result set the current page sits.
export type TransactionPage = {
  items: Transaction[];
  total: number;
  limit: number;
  offset: number;
};

export type TransactionPageParams = {
  /** Omit for "all" (the backend has no wildcard status value). */
  status?: TransactionStatus;
  limit?: number;
  offset?: number;
  /** Server-side search across the caller's history. */
  q?: string;
  /** Server-side direction filter (Incoming / Outgoing chips). */
  direction?: "in" | "out";
  /** Server-side currency filter (ISO code). */
  currency?: string;
  /** Server-side date floor, ISO-8601. */
  since?: string;
};

/**
 * `OrderOut` has no `direction` field — mirrors the backend's own
 * projection (`app/domain/order_direction.py`): the `order_type` column
 * (`OnRamp`/`OffRamp`) wins, falling back to the legacy numeric
 * `client_metadata.order_type` (`0`/`1`) for rows that predate that column.
 */
function directionFromOrder(order: Order): TransactionDirection {
  const type = order.order_type?.trim().toLowerCase();
  if (type === "onramp") return "in";
  if (type === "offramp") return "out";
  const legacy = (order.client_metadata as Record<string, unknown> | null)?.["order_type"];
  if (legacy === 0 || legacy === "0") return "in";
  if (legacy === 1 || legacy === "1") return "out";
  return "unknown";
}

/**
 * Prefer first-class `payment` on TransactionOut; fall back to the accept-time
 * snapshot under `client_metadata.payment` on OrderOut.
 */
export function paymentFromOrderMetadata(
  metadata: Record<string, unknown> | null | undefined,
): TransactionPayment | null {
  const raw = metadata?.["payment"];
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const out: TransactionPayment = {
    party_name: typeof p.party_name === "string" ? p.party_name : null,
    account_name: typeof p.account_name === "string" ? p.account_name : null,
    account_number: typeof p.account_number === "string" ? p.account_number : null,
    account_kind: typeof p.account_kind === "string" ? p.account_kind : null,
    method_type: typeof p.method_type === "string" ? p.method_type : null,
    network_id: typeof p.network_id === "string" ? p.network_id : null,
    network_name: typeof p.network_name === "string" ? p.network_name : null,
  };
  if (
    !out.party_name &&
    !out.account_name &&
    !out.account_number &&
    !out.method_type &&
    !out.network_name
  ) {
    return null;
  }
  return out;
}

/**
 * `GET /v1/orders` and `GET /v1/transactions` are both thin views over the
 * same `merchant_orders` row (same `id` — safe to pass into
 * `transactionsApi.get`/`useOrderStatus` interchangeably); only the wire
 * shape and the list endpoint's filter/pagination support differ. See
 * docs/api-contract.md "Transaction history filters & pagination".
 */
/**
 * Order status polls often omit `client_metadata.payment` even when
 * `GET /v1/transactions` already resolved the counterparty. Prefer the
 * richer existing snapshot so activity/detail names do not disappear.
 */
export function mergeTransactionPreferPayment(
  previous: Transaction | undefined,
  next: Transaction,
): Transaction {
  const merged = keepFoldedPayment(previous, next);
  if (!previous?.payment) return merged;
  if (merged.payment?.party_name || merged.payment?.account_name) return merged;
  return { ...merged, payment: previous.payment };
}

/**
 * A row Mboka folded (an OffRamp payout plus the USDT send that funded it)
 * shows what left the account. An order poll only knows the payout leg, so
 * it may update the status but never replace the folded amounts or legs.
 */
function keepFoldedPayment(previous: Transaction | undefined, next: Transaction): Transaction {
  if (!previous?.legs?.length) return next;
  return {
    ...next,
    amount_fiat: previous.amount_fiat,
    currency: previous.currency,
    fee_amount: previous.fee_amount,
    fee_currency: previous.fee_currency,
    fee_status: previous.fee_status,
    source_amount: previous.source_amount,
    source_currency: previous.source_currency,
    destination_amount: previous.destination_amount,
    destination_currency: previous.destination_currency,
    send_id: previous.send_id,
    legs: previous.legs,
    tx_hash: next.tx_hash || previous.tx_hash,
    crypto_network: previous.crypto_network ?? next.crypto_network,
  };
}

/** Push a polled order row into React Query caches so lists/detail update without waiting for a refetch. */
export function patchTransactionCachesFromOrder(queryClient: QueryClient, order: Order): void {
  const tx = mapOrderToTransaction(order);
  queryClient.setQueryData<Transaction | null>([QK.transaction, order.id], (prev) =>
    prev ? mergeTransactionPreferPayment(prev, { ...prev, ...tx }) : tx,
  );
  queryClient.setQueryData<TransactionList>([QK.transactions], (prev) => {
    if (!prev?.items?.length) return prev;
    const idx = prev.items.findIndex((row) => row.id === order.id);
    if (idx < 0) return prev;
    const items = prev.items.slice();
    items[idx] = mergeTransactionPreferPayment(items[idx], { ...items[idx], ...tx });
    return { ...prev, items };
  });
  queryClient.setQueriesData<TransactionPage>({ queryKey: [QK.transactionsPage] }, (prev) => {
    if (!prev?.items?.length) return prev;
    const idx = prev.items.findIndex((row) => row.id === order.id);
    if (idx < 0) return prev;
    const items = prev.items.slice();
    items[idx] = mergeTransactionPreferPayment(items[idx], { ...items[idx], ...tx });
    return { ...prev, items };
  });
}

/**
 * Build a Home/activity row from an accept response so the feed updates before
 * the next list poll. Returns null when the merchant order id is unusable
 * (never invents an id from quote text).
 */
export function transactionFromOrderAccept(accepted: OrderAccept): Transaction | null {
  const id = sanitizeMerchantOrderId(accepted.merchant_order_id);
  if (id == null) return null;
  const order = accepted.order;
  if (!order || typeof order !== "object") return null;
  const now = new Date().toISOString();
  return {
    id,
    direction: order.order_type === "OnRamp" ? "in" : order.order_type === "OffRamp" ? "out" : "unknown",
    // Accept responses are always mid-flight; never mark completed from quote JSON.
    status: "processing",
    amount_fiat: String(order.amount_fiat ?? ""),
    currency: String(order.currency ?? ""),
    aggregator_order_id: typeof order.order_id === "string" ? order.order_id : null,
    external_order_id: null,
    wallet_address: order.wallet_address ?? null,
    provider: accepted.provider || null,
    order_type: order.order_type ?? null,
    crypto_currency: order.crypto_currency ?? null,
    crypto_network: order.crypto_network ?? null,
    exchange_rate: order.exchange_rate ?? null,
    psp_transaction_id: order.psp_transaction_id ?? null,
    payment: null,
    tx_hash: null,
    memo: null,
    financial_account_id: null,
    source: null,
    created_at: now,
    updated_at: now,
  };
}

/**
 * Insert-or-update a transaction in list/detail caches (optimistic accept).
 * Unlike {@link patchTransactionCachesFromOrder}, missing rows are prepended
 * so Home shows the new txn immediately after Done.
 */
export function upsertTransactionInCaches(
  queryClient: QueryClient,
  tx: Transaction,
): void {
  const id = sanitizeMerchantOrderId(tx.id);
  if (id == null) return;
  const safeTx: Transaction = { ...tx, id };

  queryClient.setQueryData<Transaction | null>([QK.transaction, id], (prev) =>
    prev ? mergeTransactionPreferPayment(prev, { ...prev, ...safeTx }) : safeTx,
  );

  queryClient.setQueryData<TransactionList>([QK.transactions], (prev) => {
    if (!prev) return { items: [safeTx], total: 1 };
    const idx = prev.items.findIndex((row) => row.id === id);
    if (idx >= 0) {
      const items = prev.items.slice();
      items[idx] = mergeTransactionPreferPayment(items[idx], { ...items[idx], ...safeTx });
      return { ...prev, items };
    }
    return {
      ...prev,
      items: [safeTx, ...prev.items],
      total: (prev.total ?? prev.items.length) + 1,
    };
  });

  queryClient.setQueriesData<TransactionPage>({ queryKey: [QK.transactionsPage] }, (prev) => {
    if (!prev) return prev;
    const idx = prev.items.findIndex((row) => row.id === id);
    if (idx >= 0) {
      const items = prev.items.slice();
      items[idx] = mergeTransactionPreferPayment(items[idx], { ...items[idx], ...safeTx });
      return { ...prev, items };
    }
    // Only prepend onto the first page (offset 0); other pages stay untouched.
    if ((prev.offset ?? 0) !== 0) return prev;
    return {
      ...prev,
      items: [safeTx, ...prev.items],
      total: (prev.total ?? prev.items.length) + 1,
    };
  });
}

export function mapOrderToTransaction(order: Order): Transaction {
  return {
    id: order.id,
    direction: directionFromOrder(order),
    status: order.status,
    amount_fiat: order.amount_fiat,
    currency: order.currency_code,
    aggregator_order_id: order.aggregator_order_id,
    external_order_id: order.external_order_id,
    wallet_address: order.wallet_address,
    provider: order.provider,
    order_type: order.order_type,
    crypto_currency: order.crypto_currency,
    crypto_network: order.crypto_network,
    exchange_rate: order.exchange_rate,
    psp_transaction_id: order.psp_transaction_id,
    payment: paymentFromOrderMetadata(order.client_metadata),
    tx_hash: null,
    memo: null,
    financial_account_id: null,
    source: null,
    created_at: order.created_at,
    updated_at: order.updated_at,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function optionalString(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function toAmount(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value).trim();
  if (!raw) return null;
  return Number.isFinite(Number(raw.replace(/,/g, ""))) ? raw : null;
}

function parseTransactionId(value: unknown): number | string | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    return trimmed;
  }
  return null;
}

function parseDirection(value: unknown): TransactionDirection | null {
  const key = optionalString(value)?.toLowerCase();
  if (key === "in" || key === "out" || key === "unknown") return key;
  return null;
}

function parseStatus(value: unknown): TransactionStatus | null {
  const key = optionalString(value)?.toLowerCase();
  // Card / conversion statuses map onto the same UI chips as order statuses —
  // labels are already "Settled" / "Pending".
  if (
    key === "settled" ||
    key === "captured" ||
    key === "successful" ||
    key === "success" ||
    key === "approved"
  ) {
    return "completed";
  }
  if (
    key === "pending" ||
    key === "authorized" ||
    key === "authorised" ||
    key === "clearing" ||
    key === "accepted" ||
    key === "quoted" ||
    key === "new" ||
    key === "submitted" ||
    key === "onramp_processing"
  ) {
    return "processing";
  }
  if (key === "rejected") return "failed";
  if (key === "paid") return "completed";
  if (key === "cancelled" || key === "void" || key === "expired") return "canceled";
  if (
    key === "processing" ||
    key === "completed" ||
    key === "failed" ||
    key === "refunded" ||
    key === "canceled" ||
    key === "frozen" ||
    key === "declined"
  ) {
    return key;
  }
  return null;
}

/**
 * Normalize a `GET /v1/transactions` (or detail) wire row, including projected
 * inbound account credits (`acr_…` ids) with optional `tx_hash` / `memo` /
 * `crypto_network`. Returns `null` when required fields are missing — fail
 * closed; never invents hashes, memos, or amounts.
 */
/** Card-spend brand from Mboka (`merchant` on card rows); null when absent. */
function normalizeMerchant(raw: unknown): TransactionMerchant | null {
  const m = asRecord(raw);
  if (!m) return null;
  const logo = optionalString(m.logo_url ?? m.logoUrl);
  const merchant: TransactionMerchant = {
    name: optionalString(m.name),
    domain: optionalString(m.domain),
    // Only https logos: this lands in an <img src> in a financial list.
    logo_url: logo && /^https:\/\//i.test(logo) ? logo : null,
    category: optionalString(m.category),
  };
  return merchant.name || merchant.logo_url ? merchant : null;
}

/** Legs of a folded payment; malformed entries are dropped (fail closed). */
export function normalizeTransactionLegs(raw: unknown): TransactionLeg[] | null {
  if (!Array.isArray(raw)) return null;
  const legs = raw
    .map((value): TransactionLeg | null => {
      const leg = asRecord(value);
      if (!leg) return null;
      const kind = optionalString(leg.kind);
      if (!kind) return null;
      return {
        id: optionalString(leg.id),
        kind,
        status: optionalString(leg.status),
        amount: optionalString(leg.amount),
        currency: optionalString(leg.currency)?.toUpperCase() ?? null,
        fee_amount: optionalString(leg.fee_amount),
        fee_currency: optionalString(leg.fee_currency)?.toUpperCase() ?? null,
        network: optionalString(leg.network),
        tx_hash: optionalString(leg.tx_hash),
        reference: optionalString(leg.reference),
        amount_out: optionalString(leg.amount_out),
        currency_out: optionalString(leg.currency_out)?.toUpperCase() ?? null,
        created_at: optionalString(leg.created_at),
      };
    })
    .filter((leg): leg is TransactionLeg => leg !== null);
  return legs.length ? legs : null;
}

export function normalizeTransactionWire(raw: unknown): Transaction | null {
  const row = asRecord(raw);
  if (!row) return null;

  const id = parseTransactionId(row.id);
  const direction = parseDirection(row.direction) ?? "unknown";
  const status = parseStatus(row.status);
  const amount = toAmount(row.amount_fiat ?? row.amount);
  const currency = optionalString(row.currency ?? row.currency_code)?.toUpperCase();
  const createdAt = optionalString(row.created_at ?? row.createdAt ?? row.observed_at);
  const updatedAt =
    optionalString(row.updated_at ?? row.updatedAt ?? row.observed_at) ?? createdAt;

  if (id === null || !status || !amount || !currency || !createdAt || !updatedAt) {
    return null;
  }

  const paymentRaw = asRecord(row.payment);
  const payment = paymentRaw
    ? paymentFromOrderMetadata({ payment: paymentRaw })
    : null;

  const provider = optionalString(row.provider);
  const source = optionalString(row.source);
  let cryptoNetwork = optionalString(
    row.crypto_network ?? row.cryptoNetwork ?? row.network,
  );
  // Mboka credit projection today sets provider=stellar without crypto_network.
  // Collect rows already name their source chain; do not relabel them Stellar.
  if (
    !cryptoNetwork &&
    source !== "cctp_transfer" &&
    (String(provider || "").toLowerCase().includes("stellar") ||
      String(id).startsWith("acr_"))
  ) {
    cryptoNetwork = "Stellar";
  }

  return {
    id,
    direction,
    status,
    amount_fiat: amount,
    currency,
    aggregator_order_id: optionalString(row.aggregator_order_id),
    external_order_id: optionalString(row.external_order_id),
    wallet_address: optionalString(row.wallet_address ?? row.walletAddress),
    provider,
    order_type: optionalString(row.order_type) as Order["order_type"] | null,
    crypto_currency: optionalString(row.crypto_currency)?.toUpperCase() ?? null,
    crypto_network: cryptoNetwork,
    exchange_rate: optionalString(row.exchange_rate),
    psp_transaction_id: optionalString(row.psp_transaction_id),
    payment,
    tx_hash: optionalString(row.tx_hash ?? row.txHash ?? row.transaction_hash),
    memo: optionalString(row.memo),
    financial_account_id: optionalString(
      row.financial_account_id ?? row.financialAccountId ?? row.account_id,
    ),
    card_id: optionalString(row.card_id ?? row.cardId),
    merchant: normalizeMerchant(row.merchant),
    source,
    stage: optionalString(row.stage),
    source_currency: optionalString(row.source_currency ?? row.sourceCurrency)?.toUpperCase() ?? null,
    source_amount: optionalString(row.source_amount ?? row.sourceAmount),
    stable_amount: optionalString(row.stable_amount ?? row.stableAmount),
    stable_currency: optionalString(row.stable_currency ?? row.stableCurrency)?.toUpperCase() ?? null,
    destination_amount: optionalString(row.destination_amount ?? row.destinationAmount),
    destination_currency:
      optionalString(row.destination_currency ?? row.destinationCurrency)?.toUpperCase() ?? null,
    source_chain: optionalString(row.source_chain ?? row.sourceChain),
    source_tx_hash: optionalString(row.source_tx_hash ?? row.sourceTxHash),
    burn_tx_hash: optionalString(row.burn_tx_hash ?? row.burnTxHash),
    mint_tx_hash: optionalString(row.mint_tx_hash ?? row.mintTxHash),
    fee_amount: optionalString(row.fee_amount ?? row.feeAmount),
    fee_currency: optionalString(row.fee_currency ?? row.feeCurrency),
    fee_status: optionalString(row.fee_status ?? row.feeStatus),
    send_id: optionalString(row.send_id ?? row.sendId),
    legs: normalizeTransactionLegs(row.legs),
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

export const transactionsApi = {
  // Note: the backend route does not currently accept filter/pagination
  // query params — it returns the newest 50 rows for the scoped
  // business/user. Kept for the surfaces that only ever needed that page
  // (Home "Recent activity", Wallets/Cards recents, Reports, tx detail's
  // list-cache fallback) — see listPage below for the paginated screen.
  // Rows are normalized so projected credit fields (`tx_hash`, `memo`,
  // `acr_…` ids) are kept when present and invalid rows fail closed.
  async list(): Promise<TransactionList> {
    const raw = await apiEnvelope<unknown>("GET", "/v1/transactions");
    const obj =
      raw !== null && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;
    const rows = Array.isArray(obj?.items)
      ? obj.items
      : Array.isArray(raw)
        ? raw
        : [];
    const items = rows
      .map((row) => normalizeTransactionWire(row))
      .filter((row): row is Transaction => row !== null);
    const total =
      typeof obj?.total === "number" && Number.isFinite(obj.total) ? obj.total : items.length;
    return { items, total };
  },

  async get(id: number | string): Promise<Transaction | null> {
    const raw = await apiEnvelope<unknown>(
      "GET",
      `/v1/transactions/${encodeURIComponent(String(id))}`,
    );
    return normalizeTransactionWire(raw);
  },

  // Server-side filtered/paginated transaction history for the dedicated
  // Transactions screen. Sources pages from `GET /v1/orders?status=&limit=
  // &offset=` (which supports them, unlike `GET /v1/transactions`) and maps
  // each row back into the Transaction shape the rest of the app renders.
  // Account credits are not on `/v1/orders`, so the first page of "all" /
  // "completed" also merges `GET /v1/account-credits` (fail open if missing).
  async listPage(params: TransactionPageParams = {}): Promise<TransactionPage> {
    const offset = params.offset ?? 0;
    const status = params.status;
    const limit = params.limit ?? 20;
    const query = new URLSearchParams();
    if (status) query.set("status", status);
    if (params.q?.trim()) query.set("q", params.q.trim());
    if (params.direction) query.set("direction", params.direction);
    if (params.currency?.trim()) query.set("currency", params.currency.trim().toUpperCase());
    if (params.since) query.set("since", params.since);
    query.set("limit", String(limit));
    query.set("offset", String(offset));
    try {
      const raw = await apiEnvelope<unknown>("GET", `/v1/transactions?${query.toString()}`);
      const obj =
        raw !== null && typeof raw === "object" && !Array.isArray(raw)
          ? (raw as Record<string, unknown>)
          : null;
      const rows = Array.isArray(obj?.items) ? obj.items : [];
      const items = rows
        .map((row) => normalizeTransactionWire(row))
        .filter((row): row is Transaction => row !== null);
      const total =
        typeof obj?.total === "number" && Number.isFinite(obj.total) ? obj.total : items.length;
      return { items, total, limit, offset };
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) throw err;
      // Older API builds ignore the new query params or reject them. Fall back
      // to the orders page so the screen still loads during rollout.
    }
    // Orders have no "declined" status — card auth declines are card-only.
    const skipOrders = status === "declined";
    const page = skipOrders
      ? { items: [], total: 0, limit, offset }
      : await ordersApi.list({
          status: params.status as OrderStatus | undefined,
          limit: params.limit,
          offset: params.offset,
        });
    let items = page.items.map(mapOrderToTransaction);
    let total = page.total;
    const mergeCredits =
      offset === 0 && (status === undefined || status === "completed");
    const mergeCardTxns =
      offset === 0 &&
      (status === undefined ||
        status === "completed" ||
        status === "failed" ||
        status === "declined");

    if (mergeCredits) {
      try {
        const { accountCreditsApi, mapAccountCreditToTransaction } = await import(
          "./accountCredits"
        );
        const credits = await accountCreditsApi.list();
        const creditTxs = credits.items.map(mapAccountCreditToTransaction);
        const seen = new Set(items.map((row) => String(row.id)));
        const extras = creditTxs.filter((row) => !seen.has(String(row.id)));
        if (extras.length) {
          items = [...extras, ...items]
            .sort((a, b) =>
              String(b.created_at).localeCompare(String(a.created_at)),
            )
            .slice(0, page.limit);
          total += extras.length;
        }
      } catch {
        // Endpoint missing / unauthorized — keep orders-only page.
      }
    }

    if (mergeCardTxns) {
      try {
        const { resolveUsdFundingAccount } = await import("./cards");
        const {
          cardTransactionsApi,
          mapCardTransactionToTransaction,
        } = await import("./cardTransactions");
        const funding = await resolveUsdFundingAccount({ depositAccounts: [] });
        if (funding) {
          const cardPage = await cardTransactionsApi.listForAccount(
            funding.entityId,
            funding.accountId,
            { limit: 50 },
          );
          let cardTxs = cardPage.transactions.map(mapCardTransactionToTransaction);
          if (status === "failed") {
            // Primary "Failed" chip includes declined card authorizations.
            cardTxs = cardTxs.filter(
              (row) => row.status === "declined" || row.status === "failed",
            );
          } else if (status === "declined") {
            cardTxs = cardTxs.filter((row) => row.status === "declined");
          } else if (status === "completed") {
            cardTxs = cardTxs.filter((row) => row.status === "completed");
          }
          const seen = new Set(items.map((row) => String(row.id)));
          const extras = cardTxs.filter((row) => !seen.has(String(row.id)));
          if (extras.length) {
            // Prepend card rows without dropping this page's order rows (avoids
            // offset drift on page 2 when cards displace orders from page 1).
            items = [...extras, ...items].sort((a, b) =>
              String(b.created_at).localeCompare(String(a.created_at)),
            );
            total += extras.length;
          }
        }
      } catch {
        // Endpoint missing / unauthorized — keep orders (+ credits) page.
      }
    }

    // Orders list does not run quote/aggregator payment backfill — only the
    // stored `client_metadata.payment` snapshot. Enrich from /v1/transactions
    // so paginated history shows the same recipient names as Home.
    if (items.some((row) => !row.payment?.party_name && !row.payment?.account_name)) {
      try {
        const feed = await transactionsApi.list();
        const paymentById = new Map(
          feed.items
            .filter((row) => row.payment)
            .map((row) => [String(row.id), row.payment!] as const),
        );
        items = items.map((row) => {
          if (row.payment?.party_name || row.payment?.account_name) return row;
          const payment = paymentById.get(String(row.id));
          return payment ? { ...row, payment } : row;
        });
      } catch {
        // Feed unavailable — keep orders-only page.
      }
    }

    return {
      items,
      total,
      limit: page.limit,
      offset: page.offset,
    };
  },
};
