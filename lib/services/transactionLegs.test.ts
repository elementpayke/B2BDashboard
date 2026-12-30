import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import type { Order } from "./orders";
import { describeTransactionLegs, presentTransaction } from "./transactionPresentation";
import {
  mergeTransactionPreferPayment,
  normalizeTransactionWire,
  patchTransactionCachesFromOrder,
  type Transaction,
  type TransactionList,
} from "./transactions";

// The KES payout to "bivvon" funded from a USDT account, as Mboka now
// returns it: one row, the funding send folded under `legs`.
const wire = {
  id: 501,
  direction: "out",
  status: "refunded",
  amount_fiat: "3.19",
  currency: "USDT",
  aggregator_order_id: "agg_1",
  external_order_id: null,
  wallet_address: null,
  provider: "elementpay",
  order_type: "OffRamp",
  payment: { party_name: "bivvon", account_number: "254720752314", account_kind: "phone" },
  fee_amount: "0.01",
  fee_currency: "USDT",
  fee_status: "charged",
  source_amount: "3.19",
  source_currency: "USDT",
  destination_amount: "411.88",
  destination_currency: "KES",
  crypto_network: "POLYGON",
  legs: [
    {
      id: "snd_fund",
      kind: "stablecoin_send",
      status: "completed",
      amount: "3.19",
      currency: "USDT",
      network: "POLYGON",
    },
    { id: "501", kind: "order", status: "refunded", amount: "411.88", currency: "KES" },
    { kind: null, amount: "1" },
  ],
  created_at: "2026-12-30T13:27:00Z",
  updated_at: "2026-12-30T13:40:00Z",
};

describe("folded payments", () => {
  it("keeps the legs and drops malformed ones", () => {
    const tx = normalizeTransactionWire(wire)!;
    expect(tx.legs?.map((leg) => leg.kind)).toEqual(["stablecoin_send", "order"]);
    expect(tx.legs?.[0]).toMatchObject({ id: "snd_fund", currency: "USDT", network: "POLYGON" });
  });

  it("reads as one payout to the recipient, in what left the account", () => {
    const view = presentTransaction(normalizeTransactionWire(wire)!);
    expect(view.client).toBe("bivvon");
    expect(view.amount).toBe("−3.19 USDT");
    expect(view.receiveLabel).toBe("411.88 KES");
    expect(view.meta).toContain("Payout · KES");
    expect(view.meta).toContain("Gets 411.88 KES");
    expect(view.statusLabel).toBe("Refunded");
  });

  it("an unfolded row gets no receive label", () => {
    const view = presentTransaction(
      normalizeTransactionWire({ ...wire, legs: undefined, currency: "KES", amount_fiat: "411.88" })!,
    );
    expect(view.receiveLabel).toBeNull();
    expect(view.meta).not.toContain("Gets");
  });

  it("describes each leg in plain words", () => {
    const lines = describeTransactionLegs(normalizeTransactionWire(wire)!.legs);
    expect(lines.map((line) => line.label)).toEqual([
      "Sent 3.19 USDT on Polygon to fund the payout",
      "Paid out 411.88 KES",
    ]);
    expect(lines.map((line) => line.status)).toEqual(["Done", "Refunded"]);
    expect(describeTransactionLegs(null)).toEqual([]);
  });

  it("an order poll updates the status but keeps the folded amounts", () => {
    const folded = normalizeTransactionWire({ ...wire, status: "processing" })!;
    const poll: Transaction = {
      ...folded,
      status: "refunded",
      amount_fiat: "411.88",
      currency: "KES",
      legs: null,
      destination_amount: null,
    };
    const merged = mergeTransactionPreferPayment(folded, poll);
    expect(merged.status).toBe("refunded");
    expect(merged.amount_fiat).toBe("3.19");
    expect(merged.currency).toBe("USDT");
    expect(merged.legs).toHaveLength(2);
    expect(merged.destination_amount).toBe("411.88");
  });

  it("patching caches from an order keeps the folded list row", () => {
    const client = new QueryClient();
    const folded = normalizeTransactionWire({ ...wire, status: "processing" })!;
    client.setQueryData<TransactionList>([QK.transactions], { items: [folded], total: 1 });
    patchTransactionCachesFromOrder(client, {
      id: 501,
      status: "refunded",
      amount_fiat: "411.88",
      currency_code: "KES",
      order_type: "OffRamp",
      aggregator_order_id: "agg_1",
      external_order_id: null,
      wallet_address: null,
      created_at: wire.created_at,
      updated_at: wire.updated_at,
    } as unknown as Order);
    const [row] = client.getQueryData<TransactionList>([QK.transactions])!.items;
    expect(row.status).toBe("refunded");
    expect(row.currency).toBe("USDT");
    expect(row.payment?.party_name).toBe("bivvon");
  });
});
