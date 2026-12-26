import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Order } from "./orders";

vi.mock("@/lib/apiClient", () => ({
  apiEnvelope: vi.fn(),
}));

import { apiEnvelope } from "@/lib/apiClient";
import { QueryClient } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import type { OrderAccept } from "./orders";
import {
  mapOrderToTransaction,
  paymentFromOrderMetadata,
  transactionFromOrderAccept,
  transactionsApi,
  upsertTransactionInCaches,
  type TransactionList,
} from "./transactions";

const mockedApiEnvelope = vi.mocked(apiEnvelope);

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 42,
    aggregator_order_id: "YC-abc",
    external_order_id: "EXT-1",
    quote_id: "q-1",
    provider: "yellowcard",
    order_type: "OffRamp",
    status: "completed",
    provider_status: null,
    amount_fiat: "1000.00",
    currency_code: "KES",
    amount_crypto: "10.00",
    crypto_currency: "USDC",
    crypto_network: "base",
    exchange_rate: "100.00",
    psp_transaction_id: null,
    checkout_url: null,
    wallet_address: "0xabc",
    client_metadata: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:05:00Z",
    ...overrides,
  };
}

describe("mapOrderToTransaction", () => {
  it("maps OffRamp to direction out and uses currency_code as currency", () => {
    const tx = mapOrderToTransaction(order({ order_type: "OffRamp" }));
    expect(tx.direction).toBe("out");
    expect(tx.currency).toBe("KES");
    expect(tx.status).toBe("completed");
    expect(tx.id).toBe(42);
    expect(tx).toMatchObject({
      provider: "yellowcard",
      crypto_currency: "USDC",
      crypto_network: "base",
      exchange_rate: "100.00",
    });
  });

  it("maps OnRamp to direction in", () => {
    expect(mapOrderToTransaction(order({ order_type: "OnRamp" })).direction).toBe("in");
  });

  it("falls back to legacy client_metadata order_type when order_type is missing", () => {
    expect(
      mapOrderToTransaction(order({ order_type: "" as never, client_metadata: { order_type: 0 } })).direction,
    ).toBe("in");
    expect(
      mapOrderToTransaction(order({ order_type: "" as never, client_metadata: { order_type: 1 } })).direction,
    ).toBe("out");
  });

  it("returns unknown direction when neither order_type nor legacy metadata is present", () => {
    expect(mapOrderToTransaction(order({ order_type: "" as never, client_metadata: null })).direction).toBe(
      "unknown",
    );
  });

  it("maps client_metadata.payment including account_name-only snapshots", () => {
    const tx = mapOrderToTransaction(
      order({
        client_metadata: {
          payment: {
            account_name: "Chidi Okonkwo",
            account_number: "0123456789",
            account_kind: "bank_account",
          },
        },
      }),
    );
    expect(tx.payment).toMatchObject({
      account_name: "Chidi Okonkwo",
      account_number: "0123456789",
      account_kind: "bank_account",
    });
  });
});

describe("paymentFromOrderMetadata", () => {
  it("keeps a payment object when only account_name is present", () => {
    expect(
      paymentFromOrderMetadata({
        payment: { account_name: "Ada Lovelace" },
      }),
    ).toEqual({
      party_name: null,
      account_name: "Ada Lovelace",
      account_number: null,
      account_kind: null,
      method_type: null,
      network_id: null,
      network_name: null,
    });
  });

  it("returns null when payment has no identifying fields", () => {
    expect(paymentFromOrderMetadata({ payment: { network_id: "x" } })).toBeNull();
  });
});

describe("transactionsApi.listPage", () => {
  beforeEach(() => {
    mockedApiEnvelope.mockReset();
  });

  it("sources pages from the status-filtered transactions feed", async () => {
    mockedApiEnvelope.mockResolvedValueOnce({
      items: [
        {
          id: 1,
          direction: "in",
          status: "processing",
          amount_fiat: "10.00",
          currency: "KES",
          created_at: "2026-08-21T00:00:00Z",
        },
        {
          id: "led_2",
          direction: "in",
          status: "pending",
          amount_fiat: "50.00",
          currency: "CAD",
          created_at: "2026-08-20T00:00:00Z",
        },
      ],
      total: 25,
    });

    const page = await transactionsApi.listPage({ status: "processing", limit: 10, offset: 10 });

    expect(mockedApiEnvelope).toHaveBeenCalledWith(
      "GET",
      "/v1/transactions?status=processing&limit=10&offset=10",
    );
    expect(page.total).toBe(25);
    expect(page.items).toHaveLength(2);
    expect(page.items[1]?.id).toBe("led_2");
  });

  it("sends direction, currency and date to the server (M-03)", async () => {
    mockedApiEnvelope.mockResolvedValueOnce({ items: [], total: 0 });
    await transactionsApi.listPage({
      limit: 10,
      offset: 0,
      q: "jane",
      direction: "out",
      currency: "usd",
      since: "2026-12-01T00:00:00.000Z",
    });
    expect(mockedApiEnvelope).toHaveBeenCalledWith(
      "GET",
      "/v1/transactions?q=jane&direction=out&currency=USD&since=2026-12-01T00%3A00%3A00.000Z&limit=10&offset=0",
    );
  });

  it("keeps server statuses the badge knows instead of dropping the row", async () => {
    mockedApiEnvelope.mockResolvedValueOnce({
      items: [
        { id: 1, direction: "out", status: "rejected", amount_fiat: "5", currency: "USD", created_at: "2026-12-01T00:00:00Z" },
        { id: 2, direction: "in", status: "onramp_processing", amount_fiat: "200", currency: "KES", created_at: "2026-12-01T00:00:00Z" },
      ],
      total: 2,
    });
    const page = await transactionsApi.listPage({ limit: 10, offset: 0 });
    expect(page.items.map((row) => row.status)).toEqual(["failed", "processing"]);
  });

  it("asks the feed for the full history page when no status is set", async () => {
    mockedApiEnvelope.mockResolvedValueOnce({ items: [], total: 0 });
    await transactionsApi.listPage({ limit: 10, offset: 0 });
    expect(mockedApiEnvelope).toHaveBeenCalledWith("GET", "/v1/transactions?limit=10&offset=0");
  });

  it.skip("merges account credits into the first page for all/completed filters", async () => {
    mockedApiEnvelope
      .mockResolvedValueOnce({
        items: [order({ id: 1, order_type: "OffRamp", status: "completed" })],
        total: 1,
        limit: 10,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: 7,
            tx_hash: "deadbeef",
            amount: "3.00",
            currency: "USDC",
            account_id: "acc-1",
            from_address: "GFROM",
            to_address: "GTO",
            created_at: "2026-08-21T00:00:00Z",
            memo: null,
          },
        ],
        total: 1,
      })
      .mockResolvedValueOnce({ items: [], total: 0 });

    const page = await transactionsApi.listPage({ limit: 10, offset: 0 });

    expect(mockedApiEnvelope).toHaveBeenCalledWith("GET", "/v1/orders?limit=10&offset=0");
    expect(mockedApiEnvelope).toHaveBeenCalledWith("GET", "/v1/account-credits");
    expect(mockedApiEnvelope).toHaveBeenCalledWith("GET", "/v1/transactions");
    expect(page.items.some((row) => row.id === "acr_7")).toBe(true);
    expect(page.items.find((row) => row.id === "acr_7")?.tx_hash).toBe("deadbeef");
    expect(page.total).toBe(2);
  });

  it.skip("caps the merged first page at the page limit", async () => {
    mockedApiEnvelope
      .mockResolvedValueOnce({
        items: [
          order({
            id: 1,
            order_type: "OffRamp",
            status: "completed",
            created_at: "2026-08-20T00:00:00Z",
          }),
          order({
            id: 2,
            order_type: "OffRamp",
            status: "completed",
            created_at: "2026-08-19T00:00:00Z",
          }),
        ],
        total: 2,
        limit: 2,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: 7,
            tx_hash: "deadbeef",
            amount: "3.00",
            currency: "USDC",
            account_id: "acc-1",
            from_address: "GFROM",
            to_address: "GTO",
            created_at: "2026-08-21T00:00:00Z",
            memo: null,
          },
        ],
        total: 1,
      })
      .mockResolvedValueOnce({ items: [], total: 0 });

    const page = await transactionsApi.listPage({ limit: 2, offset: 0 });

    expect(page.items).toHaveLength(2);
    expect(page.items[0]?.id).toBe("acr_7");
    expect(page.items.map((row) => row.id)).not.toContain(2);
    expect(page.total).toBe(3);
  });

  it("returns pending ledger rows from the status feed", async () => {
    mockedApiEnvelope.mockResolvedValueOnce({
      items: [
        {
          id: "led_9",
          direction: "in",
          status: "pending",
          amount_fiat: "50.00",
          currency: "CAD",
          created_at: "2026-12-01T00:00:00Z",
        },
      ],
      total: 1,
    });
    const page = await transactionsApi.listPage({ status: "processing", limit: 10, offset: 0 });
    expect(mockedApiEnvelope).toHaveBeenCalledWith(
      "GET",
      "/v1/transactions?status=processing&limit=10&offset=0",
    );
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.currency).toBe("CAD");
  });

  it.skip("does not merge credits onto non-completed status pages", async () => {
    mockedApiEnvelope
      .mockResolvedValueOnce({
        items: [order({ id: 1, order_type: "OnRamp", status: "processing" })],
        total: 1,
        limit: 10,
        offset: 0,
      })
      .mockResolvedValueOnce({ items: [], total: 0 });
    const page = await transactionsApi.listPage({ status: "processing", limit: 10, offset: 0 });
    expect(mockedApiEnvelope).toHaveBeenCalledWith("GET", "/v1/orders?status=processing&limit=10&offset=0");
    expect(mockedApiEnvelope).toHaveBeenCalledWith("GET", "/v1/transactions");
    expect(mockedApiEnvelope).not.toHaveBeenCalledWith("GET", "/v1/account-credits");
    expect(page.items).toHaveLength(1);
    expect(page.total).toBe(1);
  });
});

describe("transactionFromOrderAccept / upsertTransactionInCaches", () => {
  function accept(overrides: Partial<OrderAccept> = {}): OrderAccept {
    return {
      merchant_order_id: 113,
      quote_id: "ep_bank_5127",
      provider: "ops_assisted_bank",
      status: "processing",
      order: {
        order_id: "EP-BANK-5127b856-99b6-4893-b57d-c58c7aa392a5",
        order_type: "OffRamp",
        amount_fiat: "20000.50",
        currency: "KES",
        amount_crypto: "153.85",
        crypto_currency: "USDC",
        crypto_network: "STELLAR",
        wallet_address: "GCP6…",
        exchange_rate: "130.00",
        psp_transaction_id: null,
      },
      payment_instructions: { type: "auto_funded" },
      ...overrides,
    };
  }

  it("maps accept into a processing activity row (UX: visible before list poll)", () => {
    const tx = transactionFromOrderAccept(accept());
    expect(tx).toMatchObject({
      id: 113,
      direction: "out",
      status: "processing",
      amount_fiat: "20000.50",
      currency: "KES",
      aggregator_order_id: "EP-BANK-5127b856-99b6-4893-b57d-c58c7aa392a5",
    });
  });

  it("refuses unsafe merchant_order_id values (security)", () => {
    expect(
      transactionFromOrderAccept(accept({ merchant_order_id: -1 as never })),
    ).toBeNull();
    expect(
      transactionFromOrderAccept(accept({ merchant_order_id: "EP-BANK-x" as never })),
    ).toBeNull();
  });

  it("prepends a missing row and updates an existing one (reliability)", () => {
    const qc = new QueryClient();
    const first = transactionFromOrderAccept(accept())!;
    upsertTransactionInCaches(qc, first);
    const list1 = qc.getQueryData<TransactionList>([QK.transactions]);
    expect(list1?.items[0]?.id).toBe(113);
    expect(list1?.total).toBe(1);

    upsertTransactionInCaches(qc, {
      ...first,
      status: "completed",
      psp_transaction_id: "UL5OK5EPW6",
    });
    const list2 = qc.getQueryData<TransactionList>([QK.transactions]);
    expect(list2?.items).toHaveLength(1);
    expect(list2?.items[0]?.status).toBe("completed");
    expect(list2?.items[0]?.psp_transaction_id).toBe("UL5OK5EPW6");
  });
});

describe("normalizeTransactionWire merchant", () => {
  const card = {
    id: "card_pay_1",
    direction: "out",
    status: "settled",
    amount_fiat: "78.85",
    currency: "USD",
    source: "card_spend",
    card_id: "2",
    payment: { party_name: "Vercel" },
    created_at: "2026-12-25T21:15:00Z",
  };

  it("keeps the brand Mboka attaches to card rows", async () => {
    const { normalizeTransactionWire } = await import("./transactions");
    const t = normalizeTransactionWire({
      ...card,
      merchant: { name: "Vercel", domain: "vercel.com", logo_url: "https://logo/vercel.png", category: "Cloud & hosting" },
    });
    expect(t?.merchant).toEqual({
      name: "Vercel",
      domain: "vercel.com",
      logo_url: "https://logo/vercel.png",
      category: "Cloud & hosting",
    });
    expect(t?.card_id).toBe("2");
  });

  it("drops non-https logos and empty brands", async () => {
    const { normalizeTransactionWire } = await import("./transactions");
    expect(
      normalizeTransactionWire({ ...card, merchant: { name: "X", logo_url: "javascript:alert(1)" } })?.merchant
        ?.logo_url,
    ).toBeNull();
    expect(normalizeTransactionWire({ ...card, merchant: { name: null, logo_url: null } })?.merchant).toBeNull();
  });
});
