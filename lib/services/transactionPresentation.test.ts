import { describe, expect, it } from "vitest";
import {
  collectStagePhrase,
  explorerNetworkForHash,
  fiatPaymentReference,
  formatTransactionDate,
  parseApiInstant,
  presentTransaction,
  transactionReference,
} from "./transactionPresentation";
import type { Transaction } from "./transactions";

function transaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 42,
    direction: "out",
    status: "processing",
    amount_fiat: "128040",
    currency: "KES",
    aggregator_order_id: "YC-90de94b9-0981-52e2",
    external_order_id: null,
    wallet_address: null,
    created_at: "2026-08-14T11:32:00Z",
    updated_at: "2026-08-14T11:32:00Z",
    ...overrides,
  };
}

describe("presentTransaction: list titles", () => {
  it("titles a deposit with our order label by its workflow, not the order label", () => {
    const view = presentTransaction(
      transaction({
        direction: "in",
        currency: "KES",
        amount_fiat: "50",
        payment: { party_name: "O932 Elementpay fAJv6EfO", network_name: "plp_4DSkjQwe" },
      }),
    );
    expect(view.client).toBe("Deposit · KES");
    expect(view.meta).not.toContain("plp_");
    expect(view.meta).not.toContain("Elementpay");
  });

  it("titles a stablecoin payout by destination network, not the generic 'Wallet'", () => {
    const view = presentTransaction(
      transaction({
        source: "stablecoin_send",
        currency: "USDT",
        crypto_network: "polygon",
        payment: { party_name: "Wallet" },
      }),
    );
    expect(view.client).not.toBe("Wallet");
    expect(view.client).toContain("USDT");
  });
});

describe("presentTransaction", () => {
  it("never shows a PSP brand or internal slug as the counterparty, network or meta", () => {
    const view = presentTransaction(
      transaction({
        direction: "in",
        currency: "USD",
        amount_fiat: "3.75",
        payment: {
          party_name: "sent from Nuvion",
          network_name: "book-transfer-inflow-for-a2416ced-9563-4954-9fa0-ceb258e79aee",
        },
      }),
    );

    expect(view.client).toBe("Deposit · USD");
    expect(view.partyName).toBeNull();
    expect(view.networkName).toBeNull();
    expect(view.meta).not.toMatch(/nuvion/i);
    expect(view.meta).not.toContain("book-transfer");
  });

  it("keeps a real counterparty name and rail name", () => {
    const view = presentTransaction(
      transaction({
        payment: { party_name: "Jane Wanjiku", network_name: "M-PESA" },
      }),
    );
    expect(view.client).toBe("Jane Wanjiku");
    expect(view.networkName).toBe("M-PESA");
  });

  it("keeps technical IDs secondary and never surfaces partner brands", () => {
    const view = presentTransaction(transaction({ provider: "yellowcard" }));

    expect(view.client).toBe("Payout · KES");
    expect(view.client).not.toContain("yellowcard");
    expect(view.client).not.toContain("YC-");
    expect(view.meta).toContain("Ref YC-90de94");
    expect(view.amount).toBe("−128,040.00 KES");
    expect(view.statusLabel).toBe("Pending");
  });

  it("uses workflow + currency even when a counterparty string is present", () => {
    expect(presentTransaction(transaction({ provider: "Acme Payments" })).client).toBe(
      "Payout · KES",
    );
  });

  it("uses a human workflow fallback when no counterparty is returned", () => {
    expect(presentTransaction(transaction()).client).toBe("Payout · KES");
    expect(
      presentTransaction(transaction({ direction: "in", currency: "NGN" })).client,
    ).toBe("Deposit · NGN");
  });

  it("uses the external reference before aggregator and PSP references", () => {
    expect(
      transactionReference(
        transaction({
          external_order_id: "supplier-invoice-17",
          psp_transaction_id: "psp-22",
        }),
      ),
    ).toBe("supplier-invoice-17");
  });

  it("flattens payment counterparty fields for the detail modal and receipt", () => {
    const view = presentTransaction(
      transaction({
        payment: {
          party_name: "Jane Wanjiku",
          account_number: "+254712345678",
          account_kind: "phone",
          method_type: "mobile_money",
          network_name: "M-PESA",
        },
        psp_transaction_id: "QJH7K2M0X1",
      }),
    );
    expect(view.partyName).toBe("Jane Wanjiku");
    expect(view.client).toBe("Jane Wanjiku");
    expect(view.meta).toContain("Payout · KES");
    expect(view.meta).toContain("M-PESA");
    expect(view.meta).toContain("+254712345678");
    expect(view.meta).toContain("Ref QJH7K2M0X1");
    expect(view.accountName).toBeNull();
    expect(view.accountNumber).toBe("+254712345678");
    expect(view.accountKind).toBe("phone");
    expect(view.networkName).toBe("M-PESA");
    expect(view.railType).toBe("mobile");
  });

  it("uses payment.account_name as list title when party_name is missing", () => {
    const view = presentTransaction(
      transaction({
        payment: {
          account_name: "Chidi Okonkwo",
          account_number: "0123456789",
          account_kind: "bank_account",
          method_type: "bank",
        },
      }),
    );
    expect(view.partyName).toBe("Chidi Okonkwo");
    expect(view.client).toBe("Chidi Okonkwo");
    expect(view.accountName).toBeNull();
  });

  it("prefers party_name and keeps a distinct account_name as Account name", () => {
    const view = presentTransaction(
      transaction({
        payment: {
          party_name: "Jane Wanjiku",
          account_name: "JANE W KCB",
          account_number: "+254712345678",
          account_kind: "phone",
        },
      }),
    );
    expect(view.partyName).toBe("Jane Wanjiku");
    expect(view.accountName).toBe("JANE W KCB");
  });

  it("collapses matching party_name and account_name into one display name", () => {
    const view = presentTransaction(
      transaction({
        payment: {
          party_name: "Jane Wanjiku",
          account_name: "jane wanjiku",
        },
      }),
    );
    expect(view.partyName).toBe("Jane Wanjiku");
    expect(view.accountName).toBeNull();
  });
  it("prefers tx_hash then credit id for inbound Stellar deposits", () => {
    const hash =
      "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456";
    expect(
      transactionReference(
        transaction({
          id: "acr_01hqxyzcredit0001",
          direction: "in",
          currency: "USDC",
          crypto_network: "stellar_testnet",
          source: "stellar_payment",
          tx_hash: hash,
          aggregator_order_id: null,
          external_order_id: null,
        }),
      ),
    ).toBe(hash);
    expect(
      transactionReference(
        transaction({
          id: "acr_01hqxyzcredit0001",
          direction: "in",
          currency: "USDC",
          crypto_network: "stellar_testnet",
          source: "stellar_payment",
          tx_hash: null,
          aggregator_order_id: null,
          external_order_id: null,
        }),
      ),
    ).toBe("acr_01hqxyzcredit0001");
  });

  it("labels inbound Stellar credits as Stellar deposit and keeps the hash in meta", () => {
    const hash =
      "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456";
    const view = presentTransaction(
      transaction({
        id: "acr_01hqxyzcredit0001",
        direction: "in",
        status: "completed",
        amount_fiat: "25.50",
        currency: "USDC",
        crypto_network: "stellar_testnet",
        source: "stellar_payment",
        tx_hash: hash,
        memo: null,
        aggregator_order_id: null,
        external_order_id: null,
      }),
    );
    expect(view.type).toBe("Stellar deposit");
    expect(view.client).toBe("Deposit · USDC");
    expect(view.ref).toBe(hash);
    expect(view.meta).toContain("Ref a1b2c3d4e5");
    expect(view.explorerUrl).toBe(
      `https://stellar.expert/explorer/testnet/tx/${hash}`,
    );
  });

  it("uses network-aware explorers and skips stellar.expert for EVM hashes", () => {
    expect(
      presentTransaction(
        transaction({
          crypto_network: "Base",
          tx_hash: "0xdeadbeef",
        }),
      ).explorerUrl,
    ).toBe("https://sepolia.basescan.org/tx/0xdeadbeef");

    expect(
      presentTransaction(
        transaction({
          crypto_network: "Polygon",
          tx_hash: "0xabc",
        }),
      ).explorerUrl,
    ).toBe("https://amoy.polygonscan.com/tx/0xabc");
  });

  it("shows a Base collect deposit as Pending until the Stellar credit is confirmed", () => {
    const view = presentTransaction(
      transaction({
        id: "cctp_1",
        direction: "in",
        status: "processing",
        currency: "USDC",
        amount_fiat: "3.00",
        provider: "stellar",
        crypto_network: "base",
        source: "cctp_transfer",
        stage: "minting",
        source_tx_hash: "0xsource",
        burn_tx_hash: "0xburn",
      }),
    );
    expect(view.client).toBe("Deposit · USDC");
    expect(view.type).toBe("Deposit");
    expect(view.type).not.toBe("Stellar deposit");
    expect(view.statusLabel).toBe("Pending");
    expect(view.meta).toContain("crediting Stellar");

    const settled = presentTransaction(
      transaction({
        id: "cctp_1",
        direction: "in",
        status: "completed",
        currency: "USDC",
        amount_fiat: "3.00",
        provider: "stellar",
        source: "cctp_transfer",
        stage: "completed",
      }),
    );
    expect(settled.statusLabel).toBe("Settled");
    expect(settled.meta).toContain("from Base");
  });

  it("shows one EURC deposit row as Processing, then Settled USDC — no convert/swap copy", () => {
    const pending = presentTransaction(
      transaction({
        id: "swap_1",
        direction: "in",
        status: "processing",
        currency: "EURC",
        amount_fiat: "20.00",
        source: "collect_swap",
        source_currency: "EURC",
      }),
    );
    expect(pending.client).toBe("Deposit · EURC");
    expect(pending.statusLabel).toBe("Processing");
    expect(pending.amount).toContain("20.00");
    expect(pending.amount).toContain("EURC");
    expect(pending.meta).toMatch(/Awaiting on-chain confirmation/i);
    expect(pending.client).not.toMatch(/convert|swap/i);
    expect(pending.meta).not.toMatch(/convert|swap|aquarius/i);

    const settled = presentTransaction(
      transaction({
        id: "swap_1",
        direction: "in",
        status: "completed",
        currency: "USDC",
        amount_fiat: "10.80",
        source: "collect_swap",
        source_currency: "EURC",
      }),
    );
    expect(settled.client).toBe("Deposit · EURC");
    expect(settled.statusLabel).toBe("Settled");
    expect(settled.amount).toContain("10.80");
    expect(settled.amount).toContain("USDC");
    expect(settled.meta).toContain("Credited");
    expect(settled.meta).not.toMatch(/convert|swap/i);
  });

  it("detects a bank rail and exposes the bank reference regardless of currency (future Nuvion-backed local rails)", () => {
    // KES isn't a bank-account currency the dashboard supports today, but
    // rail detection and reference resolution are driven by payment shape
    // (account_kind/method_type), not currency — so this must already work
    // identically to USD/EUR once new local bank rails exist.
    const view = presentTransaction(
      transaction({
        currency: "KES",
        payment: {
          party_name: "Acme Suppliers Ltd",
          account_number: "1234567890",
          account_kind: "bank_account",
          method_type: "bank",
          network_name: "KCB Bank",
        },
        psp_transaction_id: "BANKREF-998877",
      }),
    );
    expect(view.railType).toBe("bank");
    expect(view.meta).toContain("Ref BANKREF-998877");
  });

  it("resolves fiatPaymentReference from a bank-rail psp_transaction_id for any currency", () => {
    const tx = transaction({
      currency: "KES",
      payment: { account_kind: "bank_account", method_type: "bank" },
      psp_transaction_id: "BANKREF-998877",
    });
    expect(fiatPaymentReference(tx)).toBe("BANKREF-998877");
  });

  it("still filters out crypto-looking psp_transaction_id values on a non-USD/EUR bank rail", () => {
    const hash =
      "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456";
    const tx = transaction({
      currency: "KES",
      payment: { account_kind: "bank_account", method_type: "bank" },
      psp_transaction_id: hash,
    });
    expect(fiatPaymentReference(tx)).toBeNull();
  });

  it("returns null for a non-bank, non-mobile rail regardless of currency", () => {
    const tx = transaction({
      currency: "KES",
      psp_transaction_id: "BANKREF-998877",
    });
    expect(fiatPaymentReference(tx)).toBeNull();
  });

  it("shows Stellar USDT deposit the same way while confirming", () => {
    const pending = presentTransaction(
      transaction({
        id: "swap_2",
        direction: "in",
        status: "processing",
        currency: "USDT",
        amount_fiat: "50.00",
        source: "collect_swap",
        source_currency: "USDT",
      }),
    );
    expect(pending.client).toBe("Deposit · USDT");
    expect(pending.statusLabel).toBe("Processing");
    expect(pending.meta).toMatch(/Awaiting on-chain confirmation/i);
  });

  it("shows a Stellar USDC send as Payout to Stellar · USDC", () => {
    const view = presentTransaction(
      transaction({
        id: "snd_1",
        direction: "out",
        status: "completed",
        currency: "USDC",
        amount_fiat: "2.00",
        source: "stablecoin_send",
        crypto_network: "Stellar",
      }),
    );
    expect(view.client).toBe("Payout to Stellar · USDC");
    expect(view.statusLabel).toBe("Settled");
    expect(view.type).toBe("Payout");
  });

  it("names the destination chain for on-chain sends with no recipient name — e.g. Arc, not a generic Payout", () => {
    const view = presentTransaction(
      transaction({
        id: "snd_2",
        direction: "out",
        status: "processing",
        currency: "USDC",
        amount_fiat: "500.00",
        source: "stablecoin_send",
        crypto_network: "Arc",
      }),
    );
    expect(view.client).toBe("Payout to Arc · USDC");
  });

  it("still prefers a known recipient name over the chain for an on-chain send", () => {
    const view = presentTransaction(
      transaction({
        id: "snd_3",
        direction: "out",
        status: "completed",
        currency: "USDC",
        amount_fiat: "500.00",
        source: "stablecoin_send",
        crypto_network: "Arc",
        payment: { party_name: "Jane Doe" },
      }),
    );
    expect(view.client).toBe("Jane Doe");
  });
});

describe("formatTransactionDate", () => {
  it("labels today and yesterday relative to the supplied clock", () => {
    const now = new Date(2026, 7, 14, 16, 0);
    expect(formatTransactionDate(new Date(2026, 7, 14, 14, 32).toISOString(), now)).toMatch(
      /^Today, /,
    );
    expect(formatTransactionDate(new Date(2026, 7, 13, 14, 32).toISOString(), now)).toMatch(
      /^Yesterday, /,
    );
  });

  it("treats a naive timestamp as UTC and formats it in the browser zone", () => {
    const naive = "2026-09-22T19:38:13";
    const zoned = "2026-09-22T19:38:13Z";
    expect(parseApiInstant(naive).getTime()).toBe(parseApiInstant(zoned).getTime());
    expect(formatTransactionDate(naive, new Date("2026-09-23T07:00:00Z"))).toBe(
      formatTransactionDate(zoned, new Date("2026-09-23T07:00:00Z")),
    );
  });

  it("handles invalid timestamps without fabricating a date", () => {
    expect(formatTransactionDate("not-a-date")).toBe("Date unavailable");
  });

  it("includes the year for transactions outside the current year", () => {
    const now = new Date(2026, 7, 14, 16, 0);
    expect(formatTransactionDate(new Date(2025, 0, 5, 9, 15).toISOString(), now)).toContain(
      "2025",
    );
  });
});

describe("collectStagePhrase corridor stages", () => {
  it("maps fiat_received / bridging / credited for corridor bridge UX", () => {
    expect(collectStagePhrase("fiat_received")).toBe("Fiat received");
    expect(collectStagePhrase("bridging")).toBe("Bridging to Stellar");
    expect(collectStagePhrase("credited")).toBe("Credited");
  });
});

describe("fee disclosure on transaction rows", () => {
  it("shows a real fee as a bare figure, labelled by the row", () => {
    const p = presentTransaction(
      transaction({ status: "completed", fee_amount: "1.5", fee_currency: "KES" }),
    );
    // No "Fee " prefix: the slot is labelled, and repeating it reads oddly
    // beside the amount.
    expect(p.feeLabel).toBe("1.50 KES");
  });

  it("falls back to the transaction currency when the fee has none", () => {
    const p = presentTransaction(
      transaction({ status: "completed", fee_amount: "2", fee_currency: null }),
    );
    expect(p.feeLabel).toBe("2.00 KES");
  });

  it("states an explicit zero as free instead of going blank", () => {
    // The old behaviour returned null here, making a free transfer and one
    // whose fee never arrived look identical.
    const p = presentTransaction(
      transaction({ status: "completed", fee_amount: "0.00", fee_currency: "KES" }),
    );
    expect(p.feeLabel).toBe("No fee");
  });

  it("says a settled row's fee was never reported, rather than implying free", () => {
    const p = presentTransaction(transaction({ status: "completed", fee_amount: null }));
    expect(p.feeLabel).toBe("Fee not reported");
  });

  it("leaves an incoming row's unknown fee blank rather than 'not reported' (M-01)", () => {
    const p = presentTransaction(
      transaction({ status: "completed", direction: "in", fee_amount: null }),
    );
    expect(p.feeLabel).toBeNull();
  });

  it("says a failed payout's fee was not charged (M-01)", () => {
    const p = presentTransaction(
      transaction({
        status: "failed",
        direction: "out",
        currency: "USD",
        fee_amount: "6.00",
        fee_currency: "USD",
        fee_status: "not_charged",
      }),
    );
    expect(p.feeLabel).toBe("6.00 USD not charged");
  });

  it("promises nothing while the transaction is still moving", () => {
    const p = presentTransaction(transaction({ status: "processing", fee_amount: null }));
    expect(p.feeLabel).toBeNull();
  });

  it("keeps the fee out of the truncating meta line", () => {
    const p = presentTransaction(
      transaction({ status: "completed", fee_amount: "1.5", fee_currency: "KES" }),
    );
    expect(p.meta).not.toMatch(/fee/i);
  });
});

describe("explorer links for order tx hashes", () => {
  const stellarHash = "5ff5942654d9ded8b738ee9deb51c9c5f38963d47194c0b01bad32e5f0c7f347";
  const evmHash = `0x${"ab".repeat(32)}`;

  it("links an EVM payout hash on its own chain", () => {
    const view = presentTransaction(
      transaction({ status: "completed", crypto_network: "BASE", tx_hash: evmHash }),
    );
    expect(view.explorerUrl).toBe(`https://sepolia.basescan.org/tx/${evmHash}`);
  });

  it("links a bare 64-hex hash to Stellar even when the order network is EVM", () => {
    const view = presentTransaction(
      transaction({ status: "completed", crypto_network: "BASE", tx_hash: stellarHash }),
    );
    expect(view.explorerUrl).toContain("stellar.expert/explorer/");
    expect(view.explorerUrl).toContain(stellarHash);
  });

  it("has no explorer link without a hash", () => {
    expect(presentTransaction(transaction({ crypto_network: "BASE" })).explorerUrl).toBeNull();
  });

  it("explorerNetworkForHash only overrides bare 64-hex hashes", () => {
    expect(explorerNetworkForHash(evmHash, "BASE")).toBe("BASE");
    expect(explorerNetworkForHash(stellarHash, "BASE")).toBe("stellar");
    expect(explorerNetworkForHash(stellarHash, "stellar_testnet")).toBe("stellar_testnet");
    expect(explorerNetworkForHash(null, "BASE")).toBe("BASE");
    expect(explorerNetworkForHash("0xabc", null)).toBeNull();
  });
});

describe("fiat-account deposit rows", () => {
  const fund = (overrides: Partial<Transaction> = {}) =>
    transaction({
      id: "fro_abc" as never,
      direction: "in",
      source: "africa_fund_orchestration",
      currency: "USDC",
      amount_fiat: "7.68",
      source_amount: "1000",
      source_currency: "KES",
      stable_currency: "USDC",
      destination_currency: "EUR",
      payment: { network_name: "M-Pesa" } as Transaction["payment"],
      ...overrides,
    });

  it("shows the order number the deposit confirmation showed (M-21)", () => {
    const row = fund({
      merchant_order_id: 126,
      aggregator_order_id: "b69c8c91d6a1f0e2c3b4a5968778695a4b3c2d1e0f96d06",
      psp_transaction_id: "SKL4ABC123",
    });
    expect(transactionReference(row)).toBe("#126");
    expect(presentTransaction(row).meta).toContain("Ref #126");
  });

  it("falls back to the old reference without an order number", () => {
    const row = fund({ merchant_order_id: null, aggregator_order_id: "agg_1" });
    expect(transactionReference(row)).toBe("agg_1");
  });

  it("keeps other rows on their own reference", () => {
    const row = transaction({ merchant_order_id: 126, aggregator_order_id: "agg_2" });
    expect(transactionReference(row)).toBe("agg_2");
  });

  it("names the payer by a masked phone, not the account holder (M-21)", () => {
    const view = presentTransaction(
      fund({
        payment: {
          network_name: "M-Pesa",
          account_kind: "phone",
          account_number: "+254712345678",
          party_name: "isafari inc",
        } as Transaction["payment"],
      }),
    );
    expect(view.meta).toContain("From •••• 5678");
    expect(view.meta).not.toContain("712345678");
    expect(view.client).toBe("M-Pesa → EUR");
  });

  it("shows no payer for bank deposits or a missing number", () => {
    const bank = presentTransaction(
      fund({
        payment: { network_name: "Bank", account_kind: "bank_account", account_number: "0123456789" } as Transaction["payment"],
      }),
    );
    expect(bank.meta).not.toContain("From");
    expect(presentTransaction(fund()).meta).not.toContain("From");
  });

  it("reads as one M-Pesa → EUR row while converting", () => {
    const view = presentTransaction(
      fund({ status: "processing", stage: "converting", route: "bridged" }),
    );
    expect(view.client).toBe("M-Pesa → EUR");
    expect(view.statusLabel).toBe("Converting");
    expect(view.meta).toContain("Converting USDC to EUR · a few minutes");
  });

  it("shows what was paid once settled in EUR", () => {
    const view = presentTransaction(
      fund({
        status: "completed",
        stage: "settled",
        amount_fiat: "6.55",
        currency: "EUR",
        destination_amount: "6.55",
      }),
    );
    expect(view.amount).toBe("+6.55 EUR");
    expect(view.meta).toContain("Paid 1,000.00 KES");
  });

  it("says why a conversion failed", () => {
    const view = presentTransaction(
      fund({ status: "failed", stage: "failed", memo: "Payment was not completed" }),
    );
    expect(view.meta).toContain("Not converted · Payment was not completed");
  });

  it("falls back to Mobile money when the network is unknown", () => {
    const view = presentTransaction(fund({ payment: null, stage: "paying" }));
    expect(view.client).toBe("Mobile money → EUR");
    expect(view.meta).toContain("Waiting for payment");
  });
});
