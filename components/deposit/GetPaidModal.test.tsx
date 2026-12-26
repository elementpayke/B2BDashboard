// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const copyText = vi.hoisted(() => vi.fn().mockResolvedValue(true));
vi.mock("@/lib/clipboard", () => ({ copyText }));

import GetPaidModal, { getPaidShareText, type GetPaidAccount } from "./GetPaidModal";

const usd: GetPaidAccount = {
  key: "fiat:acc-usd",
  label: "US Dollar",
  rail: "Bank transfer",
  ready: true,
  sections: [
    {
      title: "Domestic transfer",
      rows: [
        { label: "Account number", value: "123456789", copyValue: "123456789" },
        { label: "Routing number", value: "021000021", copyValue: "021000021" },
        { label: "Monthly fee", value: "5 USD/month" },
      ],
    },
  ],
};
const usdc: GetPaidAccount = {
  key: "stablecoin:acc-usdc",
  label: "USDC · Stellar",
  rail: "Stablecoin · Stellar",
  ready: true,
  sections: [
    {
      title: "Stablecoin deposit",
      rows: [{ label: "Deposit address", value: "GABC123", copyValue: "GABC123" }],
    },
  ],
  note: "Send only USDC on Stellar.",
};
const eurPending: GetPaidAccount = {
  key: "fiat:acc-eur",
  label: "Euro",
  rail: "SEPA",
  ready: false,
  sections: [{ title: "Mboka transfer", rows: [{ label: "Mboka number", value: "M1", copyValue: "M1" }] }],
};

function renderModal(accounts: GetPaidAccount[]) {
  const onCreatePaymentLink = vi.fn();
  const onOpenAccounts = vi.fn();
  render(<GetPaidModal accounts={accounts} onCreatePaymentLink={onCreatePaymentLink} onOpenAccounts={onOpenAccounts} />);
  return { onCreatePaymentLink, onOpenAccounts };
}

describe("GetPaidModal", () => {
  afterEach(() => {
    copyText.mockClear();
    Reflect.deleteProperty(navigator, "share");
  });

  it("lists ready accounts, notes pending ones, and shows the first account's details", () => {
    renderModal([usd, usdc, eurPending]);
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.textContent)).toEqual(["US Dollar", "USDC · Stellar"]);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/Euro isn't listed/)).toBeInTheDocument();
    expect(screen.getByText("123456789")).toBeInTheDocument();
    // Fees and balances aren't receiving details.
    expect(screen.queryByText("Monthly fee")).not.toBeInTheDocument();
  });

  it("switches account and copies a single value", async () => {
    renderModal([usd, usdc]);
    fireEvent.click(screen.getByRole("radio", { name: "USDC · Stellar" }));
    expect(screen.getByText("GABC123")).toBeInTheDocument();
    expect(screen.getByText("Send only USDC on Stellar.")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy Deposit address" }));
    });
    expect(copyText).toHaveBeenLastCalledWith("GABC123");
    expect(screen.getByRole("button", { name: "Deposit address copied" })).toBeInTheDocument();
  });

  it("shares the details through the native share sheet", () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    renderModal([usd]);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(share).toHaveBeenCalledWith({ title: "Payment details — US Dollar", text: getPaidShareText(usd) });
    expect(getPaidShareText(usd)).toContain("Routing number: 021000021");
    expect(getPaidShareText(usd)).not.toContain("Monthly fee");
  });

  it("falls back to copying when the browser can't share", async () => {
    renderModal([usd]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share" }));
    });
    expect(copyText).toHaveBeenLastCalledWith(getPaidShareText(usd));
  });

  it("offers a payment link", () => {
    const { onCreatePaymentLink } = renderModal([usd]);
    fireEvent.click(screen.getByRole("button", { name: "Create a payment link" }));
    expect(onCreatePaymentLink).toHaveBeenCalledTimes(1);
  });

  it("sends people to Accounts when nothing is ready to share", () => {
    const { onOpenAccounts, onCreatePaymentLink } = renderModal([eurPending]);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByText(/aren't ready yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to Accounts" }));
    expect(onOpenAccounts).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Create a payment link" })).toBeInTheDocument();
    expect(onCreatePaymentLink).not.toHaveBeenCalled();
  });
});
