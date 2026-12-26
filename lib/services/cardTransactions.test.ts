import { describe, expect, it } from "vitest";
import {
  isCardSpendTransaction,
  mapCardTransactionToTransaction,
  mapCardTxnStatus,
  CARD_TRANSACTIONS_MAX_ROWS,
  mergeCardTransactionList,
  normalizeCardTransaction,
  reconcileCardTransactionList,
  toCardTransactionId,
  merchantDisplayName,
} from "@/lib/services/cardTransactions";
import type { CardTransactionList } from "@/lib/services/cardTransactions";
import { presentTransaction } from "@/lib/services/transactionPresentation";
import { describeTransactionStatus } from "@/lib/services/transactionStatus";

describe("cardTransactions", () => {
  it("normalizes declined partner rows", () => {
    const row = normalizeCardTransaction({
      transaction_id: "txn_1",
      card_id: "4",
      account_id: "acct_usd",
      amount: "12.50",
      currency: "usd",
      status: "declined",
      type: "debit",
      narration: "STRIPE INVOICE",
      created_at: 1_700_000_000_000,
      card_last_four: "4242",
    });
    expect(row?.transaction_id).toBe("txn_1");
    expect(row?.status).toBe("declined");
    expect(row?.created_at).toMatch(/^\d{4}-/);
  });

  it("maps declined spend into Transaction with Declined label", () => {
    const txn = mapCardTransactionToTransaction({
      transaction_id: "txn_1",
      card_id: "4",
      account_id: "acct_usd",
      amount: "12.50",
      currency: "USD",
      status: "declined",
      type: "debit",
      narration: "STRIPE INVOICE",
      created_at: "2024-01-01T00:00:00.000Z",
      card_last_four: "4242",
      card_name: "Ops",
    });
    expect(txn.id).toBe("ctx_txn_1");
    expect(txn.status).toBe("declined");
    expect(txn.direction).toBe("out");
    expect(txn.card_id).toBe("4");
    expect(isCardSpendTransaction(txn)).toBe(true);
    expect(describeTransactionStatus(txn.status).label).toBe("Declined");
    expect(presentTransaction(txn).type).toBe("Card authorization");
    expect(presentTransaction(txn).client).toMatch(/STRIPE|Ops|Card/i);
  });

  it("maps compact status aliases", () => {
    expect(mapCardTxnStatus("denied")).toBe("declined");
    expect(mapCardTxnStatus("settled")).toBe("completed");
    expect(mapCardTxnStatus("authorized")).toBe("processing");
    expect(mapCardTxnStatus("mystery-hold")).toBe("failed");
    expect(toCardTransactionId("abc")).toBe("ctx_abc");
  });

  it("fail-closes without id or amount", () => {
    expect(
      normalizeCardTransaction({
        card_id: "4",
        account_id: "a",
        amount: "1.00",
        created_at: "2024-01-01T00:00:00.000Z",
      }),
    ).toBeNull();
    expect(
      normalizeCardTransaction({
        transaction_id: "t",
        card_id: "4",
        account_id: "a",
        created_at: "2024-01-01T00:00:00.000Z",
      }),
    ).toBeNull();
  });

  it("accepts Nuvion-style _id when transaction_id/id are absent", () => {
    const row = normalizeCardTransaction({
      _id: "txn_01HXYZ",
      card_id: "4",
      account_id: "acct_usd",
      amount: "12.50",
      currency: "USD",
      status: "completed",
      type: "debit",
      created_at: 1_700_000_000_000,
    });
    expect(row?.transaction_id).toBe("txn_01HXYZ");
  });

  it("skips out-of-range timestamps without throwing", () => {
    expect(
      normalizeCardTransaction({
        transaction_id: "t",
        card_id: "4",
        account_id: "a",
        amount: "1.00",
        created_at: Number.MAX_SAFE_INTEGER * 1000,
      }),
    ).toBeNull();
  });

  it("passes through payment_type and falls back to txn_type when type is absent", () => {
    const row = normalizeCardTransaction({
      transaction_id: "txn_2",
      card_id: "4",
      account_id: "acct_usd",
      amount: "7.00",
      currency: "usd",
      payment_type: "pos",
      txn_type: "credit",
      created_at: "2024-01-01T00:00:00.000Z",
    });
    expect(row?.payment_type).toBe("pos");
    expect(row?.type).toBe("credit");
  });

  it("merges a live row to the front and replaces the older copy by transaction id", () => {
    const merged = mergeCardTransactionList(
      {
        entity_id: "ent_1",
        account_id: "acct_usd",
        transactions: [
          {
            transaction_id: "txn_1",
            card_id: "4",
            account_id: "acct_usd",
            amount: "12.50",
            currency: "USD",
            status: "pending",
            type: "debit",
            created_at: "2024-01-01T00:00:00.000Z",
          },
        ],
      },
      {
        transaction_id: "txn_1",
        card_id: "4",
        account_id: "acct_usd",
        entity_id: "ent_1",
        amount: "12.50",
        currency: "USD",
        status: "completed",
        type: "debit",
        created_at: "2024-01-02T00:00:00.000Z",
      },
    );

    expect(merged.transactions).toHaveLength(1);
    expect(merged.transactions[0]?.status).toBe("completed");
    expect(merged.transactions[0]?.created_at).toBe("2024-01-02T00:00:00.000Z");
  });

  it("reconciles a polled snapshot without dropping live-only transactions", () => {
    const reconciled = reconcileCardTransactionList(
      {
        entity_id: "ent_1",
        account_id: "acct_usd",
        transactions: [
          {
            transaction_id: "txn_old",
            card_id: "4",
            account_id: "acct_usd",
            amount: "1.00",
            currency: "USD",
            status: "completed",
            type: "debit",
            created_at: "2024-01-01T00:00:00.000Z",
          },
        ],
      },
      {
        entity_id: "ent_1",
        account_id: "acct_usd",
        transactions: [
          {
            transaction_id: "txn_live",
            card_id: "4",
            account_id: "acct_usd",
            amount: "9.00",
            currency: "USD",
            status: "pending",
            type: "debit",
            created_at: "2024-01-01T00:02:00.000Z",
          },
        ],
      },
    );
    expect(reconciled.transactions.map((row) => row.transaction_id)).toEqual([
      "txn_live",
      "txn_old",
    ]);
  });
});

describe("merchant enrichment fields", () => {
  const rawRow = {
    transaction_id: "txn_1",
    card_id: "card_1",
    account_id: "acct_1",
    amount: "19.99",
    currency: "USD",
    created_at: "2026-09-16T09:14:00Z",
    status: "completed",
    type: "debit",
    narration: "NETFLIX.COM 866-579-7172 CA",
  };

  it("normalizes the merchant_* fields off the wire", () => {
    const row = normalizeCardTransaction({
      ...rawRow,
      merchant_name: "Netflix",
      merchant_domain: "netflix.com",
      merchant_logo_url: "https://cdn/netflix.png",
      merchant_category: "Entertainment",
    });
    expect(row?.merchant_name).toBe("Netflix");
    expect(row?.merchant_domain).toBe("netflix.com");
    expect(row?.merchant_logo_url).toBe("https://cdn/netflix.png");
    expect(row?.merchant_category).toBe("Entertainment");
  });

  it("leaves merchant fields null when the backend sent none", () => {
    const row = normalizeCardTransaction(rawRow);
    expect(row?.merchant_name).toBeNull();
    expect(row?.merchant_logo_url).toBeNull();
  });

  it("prefers the resolved brand name over the acquirer descriptor", () => {
    const row = normalizeCardTransaction({ ...rawRow, merchant_name: "Netflix" });
    const txn = mapCardTransactionToTransaction(row!);
    expect(txn.payment?.party_name).toBe("Netflix");
  });

  it("still labels the row from the descriptor when unmatched", () => {
    const row = normalizeCardTransaction(rawRow);
    const txn = mapCardTransactionToTransaction(row!);
    expect(txn.payment?.party_name).toBe("NETFLIX.COM 866-579-7172 CA");
  });

  it("attaches the brand for the UI when a logo resolved", () => {
    const row = normalizeCardTransaction({
      ...rawRow,
      merchant_name: "Netflix",
      merchant_logo_url: "https://cdn/netflix.png",
    });
    const txn = mapCardTransactionToTransaction(row!);
    expect(txn.merchant?.logo_url).toBe("https://cdn/netflix.png");
    expect(txn.merchant?.name).toBe("Netflix");
  });

  it("leaves merchant null when nothing resolved", () => {
    const txn = mapCardTransactionToTransaction(normalizeCardTransaction(rawRow)!);
    expect(txn.merchant).toBeNull();
  });

  it("keeps the raw descriptor as the decline memo", () => {
    const row = normalizeCardTransaction({
      ...rawRow,
      status: "declined",
      merchant_name: "Netflix",
    });
    const txn = mapCardTransactionToTransaction(row!);
    // The cardholder's statement shows the descriptor, not the tidy brand.
    expect(txn.memo).toBe("NETFLIX.COM 866-579-7172 CA");
  });
});

describe("card transaction list cap", () => {
  const makeRow = (i: number) =>
    normalizeCardTransaction({
      transaction_id: `txn_${i}`,
      card_id: "card_1",
      account_id: "acct_1",
      amount: "1.00",
      currency: "USD",
      created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
      status: "completed",
      type: "debit",
    })!;
  const list = (n: number, offset = 0) => ({
    entity_id: "ent_1",
    account_id: "acct_1",
    card_id: null,
    transactions: Array.from({ length: n }, (_, i) => makeRow(i + offset)).reverse(),
  });

  it("keeps the newest rows when live events push past the cap", () => {
    const merged = mergeCardTransactionList(list(CARD_TRANSACTIONS_MAX_ROWS), makeRow(9999));
    expect(merged.transactions).toHaveLength(CARD_TRANSACTIONS_MAX_ROWS);
    expect(merged.transactions[0].transaction_id).toBe("txn_9999");
  });

  it("does not grow past the cap across polls", () => {
    let cached: CardTransactionList = list(50);
    for (let poll = 1; poll <= 10; poll += 1) {
      cached = reconcileCardTransactionList(list(50, poll * 50), cached);
    }
    expect(cached.transactions).toHaveLength(CARD_TRANSACTIONS_MAX_ROWS);
    expect(cached.transactions[0].transaction_id).toBe("txn_549");
  });
});

describe("merchantDisplayName", () => {
  it.each([
    ["Payment to VERCEL INC. for 78.85 USD", "Vercel Inc."],
    ["ADDITIONAL CHARGE | Payment to X CORP. PAID FEATURES for 4.98 USD", "X Corp. Paid Features"],
    ["Reversible test payment to NAME CHEAP for 1 USD", "Name Cheap"],
    ["Payment to DIGITALOCEAN.COM for 88.86 USD", "digitalocean.com"],
    ["Payment to Spotify AB for 9.99 USD", "Spotify AB"],
    ["UBER *TRIP", "UBER *TRIP"],
    ["NETFLIX.COM 866-579-7172 CA", "NETFLIX.COM 866-579-7172 CA"],
  ])("%s -> %s", (raw, expected) => {
    expect(merchantDisplayName(raw)).toBe(expected);
  });

  it("returns null for empty input", () => {
    expect(merchantDisplayName("")).toBeNull();
    expect(merchantDisplayName(null)).toBeNull();
  });
});
