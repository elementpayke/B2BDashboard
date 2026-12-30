// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TxDetailModal, { txLiveStatusFor } from "./TxDetailModal";

const STELLAR_HASH =
  "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456";

function stellarDepositDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: "acr_01hqxyzcredit0001",
    direction: "in",
    status: "completed",
    type: "Stellar deposit",
    client: "Deposit · USDC",
    amount: "+25.50 USDC",
    amountColor: "var(--success)",
    ref: STELLAR_HASH,
    statusLabel: "Completed",
    statusIcon: "✓",
    statusColor: "var(--success)",
    statusSoft: "var(--success-soft)",
    created_at: "2026-08-20T12:00:00Z",
    updated_at: "2026-08-20T12:00:00Z",
    tx_hash: STELLAR_HASH,
    crypto_network: "stellar_testnet",
    cryptoNetworkLabel: "Stellar",
    memo: null,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${STELLAR_HASH}`,
    provider: null,
    railType: null,
    networkName: null,
    partyName: null,
    accountNumber: null,
    psp_transaction_id: null,
    ...overrides,
  };
}

describe("TxDetailModal Stellar inbound rows", () => {
  it("shows Tx hash, explorer link, and network for a Stellar credit", () => {
    render(<TxDetailModal txDetail={stellarDepositDetail()} />);

    expect(screen.getByText("Tx hash")).toBeInTheDocument();
    expect(screen.getAllByText(STELLAR_HASH).length).toBeGreaterThanOrEqual(1);
    const link = screen.getByRole("link", { name: /view on chain/i });
    expect(link).toHaveAttribute(
      "href",
      `https://stellar.expert/explorer/testnet/tx/${STELLAR_HASH}`,
    );
    expect(screen.getByText("Network")).toBeInTheDocument();
    expect(screen.getByText("Stellar")).toBeInTheDocument();
    expect(screen.queryByText("Narration")).not.toBeInTheDocument();
  });

  it("shows memo when the API returned one", () => {
    render(<TxDetailModal txDetail={stellarDepositDetail({ memo: "invoice-9" })} />);
    expect(screen.getByText("Narration")).toBeInTheDocument();
    expect(screen.getByText("invoice-9")).toBeInTheDocument();
  });

  it("does not invent a Tx hash row when hash is missing", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          tx_hash: null,
          explorerUrl: null,
          ref: "acr_01hqxyzcredit0001",
        })}
      />,
    );
    expect(screen.queryByText("Tx hash")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /view on chain/i })).not.toBeInTheDocument();
  });

  it("shows From, To, and Time for an on-chain Stellar payment", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          from_address: "GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWX",
          to_address: "GZYXWVUTSRQPONMLKJIHGFEDCBA765432ZYXWVUTSRQPONMLKJIHGFED",
          type: "Stellar send",
          client: "Payout · USDC",
          amount: "−2.00 USDC",
          direction: "out",
          hideReceipt: true,
        })}
      />,
    );

    expect(screen.getByText("From")).toBeInTheDocument();
    expect(
      screen.getByText("GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWX"),
    ).toBeInTheDocument();
    expect(screen.getByText("To")).toBeInTheDocument();
    expect(
      screen.getByText("GZYXWVUTSRQPONMLKJIHGFEDCBA765432ZYXWVUTSRQPONMLKJIHGFED"),
    ).toBeInTheDocument();
    expect(screen.getByText("Date")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view on chain/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /download pdf/i })).not.toBeInTheDocument();
  });
});

describe("TxDetailModal payout receiver", () => {
  it("shows Recipient when partyName is set", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          type: "Payout",
          client: "Payout · NGN",
          amount: "−2,720.00 NGN",
          currency: "NGN",
          amount_fiat: "2720.00",
          direction: "out",
          amountColor: "var(--ink)",
          partyName: "Chidi Okonkwo",
          accountName: null,
          accountNumber: "0123456789",
          accountKind: "bank_account",
          networkName: "Access Bank",
          railType: "bank",
          crypto_network: "polygon",
          cryptoNetworkLabel: "Polygon",
          tx_hash: null,
          explorerUrl: null,
          hideReceipt: false,
        })}
      />,
    );
    expect(screen.getByText(/^Recipient:/)).toBeInTheDocument();
    expect(screen.getByText("Chidi Okonkwo")).toBeInTheDocument();
    expect(screen.getByText("Payment type")).toBeInTheDocument();
    expect(screen.getByText("Access Bank")).toBeInTheDocument();
    expect(screen.queryByText("Bank")).not.toBeInTheDocument();
    expect(screen.getByText("Bank account")).toBeInTheDocument();
    expect(screen.getByText("0123456789")).toBeInTheDocument();
    // Without an on-chain hash, a fiat payout shows no crypto rows.
    expect(screen.queryByText("Polygon")).not.toBeInTheDocument();
    expect(screen.queryByText("Tx hash")).not.toBeInTheDocument();
  });

  it("shows Account name when distinct from Recipient", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          type: "Payout",
          client: "Payout · KES",
          amount: "−100.00 KES",
          currency: "KES",
          amount_fiat: "100.00",
          direction: "out",
          partyName: "Jane Wanjiku",
          accountName: "JANE W KCB",
          accountNumber: "+254712345678",
          accountKind: "phone",
          railType: "mobile",
          networkName: "M-PESA",
          hideReceipt: false,
        })}
      />,
    );
    expect(screen.getByText(/^Recipient:/)).toBeInTheDocument();
    expect(screen.getByText("Jane Wanjiku")).toBeInTheDocument();
    expect(screen.getByText("Account name")).toBeInTheDocument();
    expect(screen.getByText("JANE W KCB")).toBeInTheDocument();
  });
});

describe("TxDetailModal Collect deposit", () => {
  it("follows the worker stage and shows Base then burn then mint hashes", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          source: "cctp_transfer",
          status: "processing",
          statusLabel: "Pending",
          type: "Deposit",
          client: "Deposit · USDC",
          stage: "minting",
          crypto_network: "base",
          cryptoNetworkLabel: "Base",
          source_tx_hash: "0xsource",
          burn_tx_hash: "0xburn",
          mint_tx_hash: null,
          fee_amount: "0.000390",
          fee_currency: "USDC",
          tx_hash: "0xsource",
          explorerUrl: null,
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show steps" }));

    expect(screen.getByText("Received on Base")).toBeInTheDocument();
    expect(screen.getByText("Bridging")).toBeInTheDocument();
    expect(screen.getByText("Credited on Stellar")).toBeInTheDocument();
    const current = document.querySelector('[aria-current="step"]');
    expect(current?.textContent).toContain("Credited on Stellar");
    expect(screen.getByText("Base deposit")).toBeInTheDocument();
    expect(screen.getByText("0xsource")).toBeInTheDocument();
    expect(screen.getByText("Burn")).toBeInTheDocument();
    expect(screen.getByText("0xburn")).toBeInTheDocument();
    expect(screen.queryByText("Stellar mint")).not.toBeInTheDocument();
    expect(screen.getByText("Circle fee")).toBeInTheDocument();
    expect(screen.getByText("0.000390 USDC")).toBeInTheDocument();
    expect(screen.queryByText("Created")).not.toBeInTheDocument();
  });
});

describe("TxDetailModal account-ledger fees", () => {
  it("shows Fee for account_ledger rows when fee_amount is present", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          id: "aln_3",
          source: "account_ledger",
          type: "Transfer",
          client: "Incoming · EUR",
          amount: "+25.50 EUR",
          currency: "EUR",
          amount_fiat: "25.50",
          fee_amount: "2.50",
          fee_currency: "EUR",
          fee_status: "final",
          tx_hash: null,
          explorerUrl: null,
          crypto_network: null,
          cryptoNetworkLabel: null,
        })}
      />,
    );

    expect(screen.getByText("Fee")).toBeInTheDocument();
    expect(screen.getByText("2.50 EUR")).toBeInTheDocument();
    expect(screen.queryByText("Circle fee")).not.toBeInTheDocument();
  });

  it("hints non-final fee_status on the fee value", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          id: "aln_4",
          source: "account_ledger",
          type: "Transfer",
          client: "Outgoing · CAD",
          amount: "−100.00 CAD",
          currency: "CAD",
          fee_amount: "1.25",
          fee_currency: "CAD",
          fee_status: "pending_confirm",
          tx_hash: null,
          explorerUrl: null,
          crypto_network: null,
          cryptoNetworkLabel: null,
        })}
      />,
    );

    expect(screen.getByText("Fee")).toBeInTheDocument();
    expect(screen.getByText("1.25 CAD · pending confirm")).toBeInTheDocument();
  });

  it("does not infer fee currency from transaction currency when fee_currency is absent", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          id: "aln_5",
          source: "account_ledger",
          type: "Transfer",
          client: "Incoming · EUR",
          amount: "+25.50 EUR",
          currency: "EUR",
          fee_amount: "2.50",
          fee_currency: null,
          fee_status: "final",
          tx_hash: null,
          explorerUrl: null,
          crypto_network: null,
          cryptoNetworkLabel: null,
        })}
      />,
    );

    expect(screen.getByText("Fee")).toBeInTheDocument();
    expect(screen.getByText("2.50")).toBeInTheDocument();
    expect(screen.queryByText("2.50 EUR")).not.toBeInTheDocument();
  });
});

describe("TxDetailModal receipt share sheet", () => {
  it("opens an opaque share sheet with a dismiss backdrop", async () => {
    const { fireEvent } = await import("@testing-library/react");
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          type: "Deposit",
          client: "Deposit · KES",
          amount: "+300.00 KES",
          currency: "KES",
          amount_fiat: "300.00",
          hideReceipt: false,
          provider: "yellowcard",
          networkName: "M-PESA",
          partyName: "Elementpay",
          accountNumber: "+254720752314",
          accountKind: "phone",
          psp_transaction_id: "ws_CO_test",
        })}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /share receipt/i }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /dismiss share menu/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /whatsapp/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /download pdf/i })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /copy details/i })).not.toBeInTheDocument();
  });
});

describe("TxDetailModal branded hero + documents", () => {
  it("shows the Mboka brand, a settled tone and receipt actions when settled", () => {
    const { container } = render(<TxDetailModal txDetail={stellarDepositDetail()} />);
    expect(container.querySelector(".ep-txn-detail__hero--success")).not.toBeNull();
    expect(screen.getByText("Payment receipt")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download receipt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share receipt" })).toBeInTheDocument();
  });

  it("offers sharing but not a receipt while pending, in the warning tone", () => {
    const { container } = render(
      <TxDetailModal txDetail={stellarDepositDetail({ status: "processing" })} />,
    );
    expect(container.querySelector(".ep-txn-detail__hero--warning")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Share receipt" })).toBeInTheDocument();
    // A receipt is proof the money arrived, so it waits for settlement.
    expect(screen.queryByRole("button", { name: "Download receipt" })).toBeNull();
    expect(screen.getByText("Receipt available once settled.")).toBeInTheDocument();
  });

  it("uses the danger tone when failed", () => {
    const { container } = render(
      <TxDetailModal txDetail={stellarDepositDetail({ status: "failed" })} />,
    );
    expect(container.querySelector(".ep-txn-detail__hero--danger")).not.toBeNull();
  });
});

describe("TxDetailModal on-chain link for fiat payouts", () => {
  const EVM_HASH = `0x${"ab".repeat(32)}`;
  const BASESCAN = `https://sepolia.basescan.org/tx/${EVM_HASH}`;

  function mobilePayout(overrides: Record<string, unknown> = {}) {
    return stellarDepositDetail({
      type: "Payout",
      client: "Joseph Thuku Nduta",
      amount: "−128.90 KES",
      currency: "KES",
      amount_fiat: "128.90",
      direction: "out",
      amountColor: "var(--ink)",
      ref: "EP-BANK-42d082b0-6a0f-4586-8108-32bf1e26520f",
      partyName: "Joseph Thuku Nduta",
      accountNumber: "254110919165",
      accountKind: "phone",
      railType: "mobile",
      networkName: "M-PESA",
      provider: "elementpay",
      psp_transaction_id: "QGH12345AB",
      tx_hash: EVM_HASH,
      crypto_network: "BASE",
      cryptoNetworkLabel: "Base",
      explorerUrl: BASESCAN,
      ...overrides,
    });
  }

  it("links the payout's on-chain tx for a mobile money payout", () => {
    render(<TxDetailModal txDetail={mobilePayout()} />);
    expect(screen.getByText("Tx hash")).toBeInTheDocument();
    expect(screen.getByText(EVM_HASH)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /view on chain/i });
    expect(link).toHaveAttribute("href", BASESCAN);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByText("Network")).toBeInTheDocument();
    expect(screen.getByText("Base")).toBeInTheDocument();
    // The real M-Pesa confirmation stays alongside.
    expect(screen.getByText("QGH12345AB")).toBeInTheDocument();
  });

  it("links the on-chain tx for a bank payout", () => {
    render(
      <TxDetailModal
        txDetail={mobilePayout({
          accountKind: "bank_account",
          railType: "bank",
          networkName: "KCB Bank",
          accountNumber: "1234567890",
          psp_transaction_id: "BANK-REF-99",
        })}
      />,
    );
    expect(screen.getByRole("link", { name: /view on chain/i })).toHaveAttribute(
      "href",
      BASESCAN,
    );
  });

  it("shows the hash once when psp_transaction_id is the same on-chain hash", () => {
    const stellarHash = "5ff5942654d9ded8b738ee9deb51c9c5f38963d47194c0b01bad32e5f0c7f347";
    const stellarUrl = `https://stellar.expert/explorer/testnet/tx/${stellarHash}`;
    render(
      <TxDetailModal
        txDetail={mobilePayout({
          psp_transaction_id: stellarHash,
          tx_hash: stellarHash,
          explorerUrl: stellarUrl,
          crypto_network: "STELLAR",
          cryptoNetworkLabel: "Stellar",
        })}
      />,
    );
    expect(screen.getAllByText(stellarHash)).toHaveLength(1);
    expect(screen.queryByText(/mobile money reference/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view on chain/i })).toHaveAttribute(
      "href",
      stellarUrl,
    );
  });

  it("shows the hash without a link when no explorer URL is known", () => {
    render(<TxDetailModal txDetail={mobilePayout({ explorerUrl: null })} />);
    expect(screen.getByText("Tx hash")).toBeInTheDocument();
    expect(screen.getByText(EVM_HASH)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /view on chain/i })).not.toBeInTheDocument();
  });

  it("still hides From/To wallet rows on fiat payouts", () => {
    render(
      <TxDetailModal
        txDetail={mobilePayout({ from_address: "GABC", to_address: "GDEF" })}
      />,
    );
    expect(screen.queryByText("From")).not.toBeInTheDocument();
    expect(screen.queryByText("To")).not.toBeInTheDocument();
  });
});

function failedPayoutDetail(overrides: Record<string, unknown> = {}) {
  return stellarDepositDetail({
    id: 105,
    direction: "out",
    status: "failed",
    type: "Payout",
    client: "Bivvon kinanga",
    amount: "−70.68 KES",
    ref: "EP-BANK-72437bdc",
    statusLabel: "Failed",
    tx_hash: null,
    explorerUrl: null,
    created_at: "2026-12-15T09:00:00Z",
    updated_at: "2026-12-15T12:00:00Z",
    railType: "mobile",
    hideReceipt: false,
    ...overrides,
  });
}

describe("TxDetailModal failed payments (H-02)", () => {
  const failure = {
    code: "deposit_not_received",
    message:
      "The crypto for this payment was not received before the deposit window closed. No money left your account.",
    retryable: true,
    fix: "retry",
  };

  it("explains the failure and offers retry and support", () => {
    const onRetry = vi.fn();
    const onContactSupport = vi.fn();
    render(
      <TxDetailModal
        txDetail={failedPayoutDetail()}
        failure={failure}
        onRetry={onRetry}
        onContactSupport={onContactSupport}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("No money left your account.");
    fireEvent.click(screen.getByRole("button", { name: "Send again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Contact support about EP-BANK-72437bdc" }),
    );
    expect(onContactSupport).toHaveBeenCalledTimes(1);
  });

  it("falls back to a generic reason and only offers support when retry would not help", () => {
    render(
      <TxDetailModal
        txDetail={failedPayoutDetail()}
        onRetry={vi.fn()}
        onContactSupport={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("The payment could not be completed.");
    expect(screen.queryByRole("button", { name: "Send again" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Contact support/ })).toBeInTheDocument();
  });

  it("labels the edit-recipient fix", () => {
    render(
      <TxDetailModal
        txDetail={failedPayoutDetail()}
        failure={{ ...failure, code: "account_not_found", fix: "edit_recipient" }}
        onRetry={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Edit recipient and send again" }),
    ).toBeInTheDocument();
  });

  it("offers no receipt and labels the end time as the failure time", () => {
    render(<TxDetailModal txDetail={failedPayoutDetail()} failure={failure} />);
    expect(screen.queryByRole("button", { name: "Download receipt" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Failed").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("Last updated")).not.toBeInTheDocument();
  });

  it("shows no failure notice on a settled payment", () => {
    render(<TxDetailModal txDetail={failedPayoutDetail({ status: "completed" })} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download receipt" })).toBeInTheDocument();
  });
});

describe("txLiveStatusFor", () => {
  it("never tracks a final order", () => {
    expect(
      txLiveStatusFor({ detailStatus: "failed", polledStatus: "processing", isFetching: true }),
    ).toBeNull();
    expect(
      txLiveStatusFor({ detailStatus: "processing", polledStatus: "failed", isFetching: false }),
    ).toBeNull();
  });

  it("waits for a status read before claiming to track live", () => {
    expect(
      txLiveStatusFor({ detailStatus: "processing", polledStatus: undefined, isFetching: true }),
    ).toBeNull();
  });

  it("tracks a confirmed in-flight order and flags frozen ones", () => {
    expect(
      txLiveStatusFor({ detailStatus: "processing", polledStatus: "processing", isFetching: true }),
    ).toEqual({ label: "Tracking live — updates automatically", isFetching: true });
    expect(
      txLiveStatusFor({ detailStatus: "processing", polledStatus: "frozen", isFetching: false })
        ?.label,
    ).toBe("Frozen — needs review");
  });
});

describe("TxDetailModal plain-language outcome", () => {
  it("leads with a sentence and keeps the steps one tap away", () => {
    render(<TxDetailModal txDetail={stellarDepositDetail()} />);

    expect(screen.getByText("The money is in your account.")).toBeInTheDocument();
    expect(screen.queryByText("Created")).not.toBeInTheDocument();

    const toggle = screen.getByRole("button", { name: "Show steps" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(screen.getByText("Created")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide steps" }));
    expect(screen.queryByText("Created")).not.toBeInTheDocument();
  });

  it("names the recipient on an outgoing payment", () => {
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({ direction: "out", partyName: "Jane Mukami" })}
      />,
    );
    expect(screen.getByText("The money has reached Jane Mukami.")).toBeInTheDocument();
  });

  it("shows a direction chip", () => {
    render(<TxDetailModal txDetail={stellarDepositDetail()} />);
    expect(screen.getByText("Inflow")).toBeInTheDocument();
  });
});

describe("TxDetailModal references", () => {
  it("groups the references and copies one on its own", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<TxDetailModal txDetail={stellarDepositDetail()} />);

    expect(screen.getByRole("heading", { name: "References" })).toBeInTheDocument();
    expect(screen.getByText("Tx hash")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy Reference" }));
    expect(writeText).toHaveBeenCalledWith(STELLAR_HASH);
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });
});

describe("TxDetailModal counterparty", () => {
  it("shows the counterparty's address once, not in the card and a row", () => {
    const theirs = "GZYXWVUTSRQPONMLKJIHGFEDCBA765432ZYXWVUTSRQPONMLKJIHGFED";
    const ours = "GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWX";
    render(
      <TxDetailModal
        txDetail={stellarDepositDetail({
          type: "Stellar send",
          client: "Payout · USDC",
          amount: "−2.00 USDC",
          direction: "out",
          partyName: "Kito Logistics",
          from_address: ours,
          to_address: theirs,
          hideReceipt: true,
        })}
      />,
    );
    // The card carries the address we paid, so the To row that repeated it goes.
    expect(screen.getAllByText(theirs)).toHaveLength(1);
    expect(screen.queryByText("To")).not.toBeInTheDocument();
    // Our own side keeps its labelled row.
    expect(screen.getByText("From")).toBeInTheDocument();
    expect(screen.getByText(ours)).toBeInTheDocument();
  });


  it("gives the counterparty its own row with the account mark", () => {
    const { container } = render(
      <TxDetailModal
        txDetail={stellarDepositDetail({ partyName: "Jane Mukami", accountNumber: "0x12ab" })}
      />,
    );
    const card = container.querySelector(".ep-txn-detail__party-card");
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain("Jane Mukami");
    expect(card?.textContent).toContain("0x12ab");
  });
});
