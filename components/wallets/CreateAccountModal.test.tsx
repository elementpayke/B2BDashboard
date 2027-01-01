// @vitest-environment jsdom

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CreateAccountModal, { type CreateAccountModalProps } from "./CreateAccountModal";

function baseProps(overrides: Partial<CreateAccountModalProps> = {}): CreateAccountModalProps {
  return {
    createAccountName: "",
    setCreateAccountName: vi.fn(),
    createAccountKind: "bank",
    createAccountCurrency: "",
    setCreateAccountCurrency: vi.fn(),
    createAccountStablecoin: "",
    setCreateAccountStablecoin: vi.fn(),
    createAccountNetwork: "",
    setCreateAccountNetwork: vi.fn(),
    createAccountError: "",
    createAccountSaving: false,
    closeModal: vi.fn(),
    submitCreateAccount: vi.fn(),
    ...overrides,
  };
}

/**
 * The notice emphasises the amount in its own <strong>, so the sentence spans
 * several nodes. Assert against the panel's flattened text rather than a
 * single-element matcher, which breaks at the element boundary.
 */
function feeNoticeText(): string {
  const panel = document.querySelector(".ep-wallets-create__kind");
  return (panel?.textContent ?? "").replace(/\s+/g, " ").trim();
}

describe("CreateAccountModal — monthly maintenance fee disclosure", () => {
  it("shows no fee disclosure when the backend hasn't shipped supportedAccounts yet", () => {
    render(<CreateAccountModal {...baseProps({ createAccountCurrency: "USD" })} />);
    expect(screen.queryByText(/maintenance fee/i)).toBeNull();
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).not.toBeDisabled();
  });

  it("shows a disclosure and requires acknowledgment before submit when the selected currency has a fee", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountCurrency: "GBP",
          supportedAccounts: [
            {
              currency: "GBP",
              rail_type: "local_bank",
              fields: ["account_number", "sort_code"],
              monthly_maintenance_fee: { amount: "5.00", currency: "USD" },
            },
          ],
        })}
      />,
    );
    expect(screen.getAllByText(/5\.00 USD\/month/).length).toBeGreaterThan(0);
    const submitButton = screen.getByRole("button", { name: "Create account" });
    expect(submitButton).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(submitButton).not.toBeDisabled();
  });

  it("says the fee is unpublished — not silence — for a currency the schedule omits", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountCurrency: "USD",
          supportedAccounts: [
            { currency: "USD", rail_type: "ach_wire", fields: ["account_number"] },
            {
              currency: "GBP",
              rail_type: "local_bank",
              fields: ["sort_code"],
              monthly_maintenance_fee: { amount: "5.00", currency: "USD" },
            },
          ],
        })}
      />,
    );
    // An omitted figure is "we were not told", not "it is free" — the copy must
    // not let the reader infer the latter, and there is nothing to consent to.
    expect(feeNoticeText()).toMatch(/our banking partner may charge a monthly fee on this account/i);
    expect(feeNoticeText()).toMatch(/no published USD monthly fee/i);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).not.toBeDisabled();
  });

  it("states a published zero as free, and does not gate submit on acknowledging it", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountCurrency: "GBP",
          supportedAccounts: [
            {
              currency: "GBP",
              rail_type: "local_bank",
              fields: ["sort_code"],
              monthly_maintenance_fee: { amount: "0.00", currency: "GBP" },
            },
          ],
        })}
      />,
    );
    expect(feeNoticeText()).toMatch(/no monthly fee on this GBP account/i);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).not.toBeDisabled();
  });

  it("discloses a stablecoin account's fee too, and gates submit on it", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountKind: "stablecoin",
          createAccountStablecoin: "USDC",
          createAccountNetwork: "BASE",
          supportedAccounts: [
            {
              currency: "USDC",
              rail_type: "stablecoin",
              fields: ["network"],
              monthly_maintenance_fee: { amount: "2.00", currency: "USD" },
            },
          ],
        })}
      />,
    );
    expect(feeNoticeText()).toBe(
      "Our banking partner charges this account a monthly maintenance fee of USD 2.00. No subscription.",
    );
    expect(screen.getByRole("checkbox", { name: /our banking partner charges this account a 2\.00 USD\/month maintenance fee/i })).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Create account" });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(submit).not.toBeDisabled();
  });

  it("looks the stablecoin fee up by asset, not by the unused fiat currency field", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountKind: "stablecoin",
          createAccountStablecoin: "USDT",
          createAccountNetwork: "POLYGON",
          // A stale fiat selection must not pull in the USD fee.
          createAccountCurrency: "USD",
          supportedAccounts: [
            {
              currency: "USD",
              rail_type: "ach_wire",
              fields: ["account_number"],
              monthly_maintenance_fee: { amount: "5.00", currency: "USD" },
            },
            { currency: "USDT", rail_type: "stablecoin", fields: ["network"] },
          ],
        })}
      />,
    );
    expect(screen.queryByText(/maintenance fee/i)).toBeNull();
  });
});

describe("CreateAccountModal — several accounts in one currency", () => {
  const held = {
    occupiedCurrencies: ["USD"],
    currencyAccountCounts: { USD: 1 },
    accountNamesByCurrency: { USD: ["Main"] },
  };

  it("keeps a held currency selectable when the provider allows more", () => {
    render(<CreateAccountModal {...baseProps({ ...held, maxAccountsPerCurrency: 5 })} />);

    const usd = screen.getByRole("option", { name: /US Dollar \(USD\)/ }) as HTMLOptionElement;
    expect(usd.disabled).toBe(false);
    expect(usd.textContent).toContain("1 open");
    expect(usd.textContent).not.toContain("already open");
    expect(screen.getByText(/up to 5 accounts in the same currency/i)).toBeInTheDocument();
    expect(screen.queryByText(/one per currency/i)).not.toBeInTheDocument();
  });

  it("still blocks a held currency for a one-per-currency provider", () => {
    render(<CreateAccountModal {...baseProps({ ...held, maxAccountsPerCurrency: 1 })} />);

    const usd = screen.getByRole("option", { name: /US Dollar \(USD\)/ }) as HTMLOptionElement;
    expect(usd.disabled).toBe(true);
    expect(usd.textContent).toContain("already open");
    expect(screen.getByText(/one per currency/i)).toBeInTheDocument();
  });

  it("treats a missing limit as one per currency", () => {
    render(<CreateAccountModal {...baseProps({ occupiedCurrencies: ["USD"] })} />);
    const usd = screen.getByRole("option", { name: /US Dollar \(USD\)/ }) as HTMLOptionElement;
    expect(usd.disabled).toBe(true);
  });

  it("blocks a currency once it reaches the provider limit", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          occupiedCurrencies: ["USD"],
          currencyAccountCounts: { USD: 2 },
          maxAccountsPerCurrency: 2,
        })}
      />,
    );
    const usd = screen.getByRole("option", { name: /US Dollar \(USD\)/ }) as HTMLOptionElement;
    expect(usd.disabled).toBe(true);
    expect(usd.textContent).toContain("limit of 2 reached");
  });

  it("lets a second USD account through with its own name", () => {
    const submitCreateAccount = vi.fn();
    render(
      <CreateAccountModal
        {...baseProps({
          ...held,
          maxAccountsPerCurrency: 5,
          createAccountCurrency: "USD",
          createAccountName: "Payroll",
          submitCreateAccount,
        })}
      />,
    );
    const create = screen.getByRole("button", { name: "Create account" });
    expect(create).not.toBeDisabled();
    fireEvent.click(create);
    expect(submitCreateAccount).toHaveBeenCalledTimes(1);
  });

  it("refuses a name another account in that currency already uses", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          ...held,
          maxAccountsPerCurrency: 5,
          createAccountCurrency: "USD",
          createAccountName: "  main ",
        })}
      />,
    );
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    expect(screen.getByRole("alert").textContent).toMatch(/already have a USD account called/);
  });

  it("allows the same name in a different currency", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          ...held,
          maxAccountsPerCurrency: 5,
          createAccountCurrency: "EUR",
          createAccountName: "Main",
        })}
      />,
    );
    expect(screen.getByRole("button", { name: "Create account" })).not.toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("CreateAccountModal — monthly fee consent and fee errors", () => {
  const GBP_FEE = [
    {
      currency: "GBP",
      rail_type: "local_bank",
      fields: ["account_number", "sort_code"],
      monthly_maintenance_fee: { amount: "5.00", currency: "GBP" },
    },
  ];

  it("sends the consent with the eligibility schedule version once the box is ticked", () => {
    const submitCreateAccount = vi.fn();
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountName: "Ops",
          createAccountCurrency: "GBP",
          supportedCurrencies: ["USD", "EUR", "GBP"],
          supportedAccounts: GBP_FEE,
          feeScheduleVersion: "2026-12-v3",
          submitCreateAccount,
        })}
      />,
    );
    const create = screen.getByRole("button", { name: "Create account" });
    expect(create).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(create);
    expect(submitCreateAccount).toHaveBeenCalledWith({ feeAcknowledged: true, feeScheduleVersion: "2026-12-v3" });
  });

  it("sends no consent for a free account", () => {
    const submitCreateAccount = vi.fn();
    render(<CreateAccountModal {...baseProps({ createAccountName: "Ops", createAccountCurrency: "USD", submitCreateAccount })} />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(submitCreateAccount).toHaveBeenCalledWith(null);
  });

  it("shows the backend's own message for a code it no longer explains (past due)", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountCurrency: "USD",
          createAccountError: "Couldn't create the account.",
          createAccountErrorCode: "account_fees_past_due" as never,
        })}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't create the account.");
    expect(screen.queryByRole("button", { name: "View account fees" })).toBeNull();
  });

  it("never offers the box without a figure: a 422 with no published fee blocks submit", () => {
    const onRefreshFeeInfo = vi.fn();
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountName: "Ops",
          createAccountCurrency: "USD",
          createAccountError: "This account has a monthly fee.",
          createAccountErrorCode: "account_fee_ack_required",
          feeInfoStatus: "ready",
          onRefreshFeeInfo,
        })}
      />,
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("We can't show this account's fee right now. Try again shortly.");
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRefreshFeeInfo).toHaveBeenCalledTimes(1);
  });

  it("waits for the eligibility re-read after a 422, then asks for the tick once a figure arrives", () => {
    const submitCreateAccount = vi.fn();
    const props = baseProps({
      createAccountName: "Ops",
      createAccountCurrency: "GBP",
      supportedCurrencies: ["USD", "EUR", "GBP"],
      createAccountError: "This account has a monthly fee.",
      createAccountErrorCode: "account_fee_ack_required",
      feeInfoStatus: "loading",
      submitCreateAccount,
    });
    const { rerender } = render(<CreateAccountModal {...props} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Checking this account's fee");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();

    rerender(<CreateAccountModal {...props} feeInfoStatus="ready" supportedAccounts={GBP_FEE} feeScheduleVersion="v9" />);
    expect(screen.getByRole("alert")).toHaveTextContent(/Tick the box to accept it/);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(submitCreateAccount).toHaveBeenCalledWith({ feeAcknowledged: true, feeScheduleVersion: "v9" });
  });

  it("keeps the box and submit disabled until the live fee figure has loaded", () => {
    const submitCreateAccount = vi.fn();
    const props = baseProps({
      createAccountName: "Ops",
      createAccountCurrency: "GBP",
      supportedCurrencies: ["USD", "EUR", "GBP"],
      supportedAccounts: GBP_FEE,
      feeInfoStatus: "loading",
      submitCreateAccount,
    });
    const { rerender } = render(<CreateAccountModal {...props} />);
    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    rerender(<CreateAccountModal {...props} feeInfoStatus="ready" feeScheduleVersion="v3" />);
    fireEvent.click(screen.getByRole("checkbox"));
    const create = screen.getByRole("button", { name: "Create account" });
    expect(create).not.toBeDisabled();
    fireEvent.click(create);
    expect(submitCreateAccount).toHaveBeenCalledWith({ feeAcknowledged: true, feeScheduleVersion: "v3" });
  });

  it("drops the consent when the fee, its currency or the schedule version changes", () => {
    const props = baseProps({
      createAccountName: "Ops",
      createAccountCurrency: "GBP",
      supportedCurrencies: ["USD", "EUR", "GBP"],
      supportedAccounts: GBP_FEE,
      feeScheduleVersion: "v3",
    });
    const { rerender } = render(<CreateAccountModal {...props} />);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("checkbox")).toBeChecked();

    // A refresh with identical values keeps it.
    rerender(<CreateAccountModal {...props} supportedAccounts={GBP_FEE.map((d) => ({ ...d }))} />);
    expect(screen.getByRole("checkbox")).toBeChecked();

    rerender(<CreateAccountModal {...props} feeScheduleVersion="v4" />);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();

    rerender(<CreateAccountModal {...props} />);
    fireEvent.click(screen.getByRole("checkbox"));
    const raised = [{ ...GBP_FEE[0], monthly_maintenance_fee: { amount: "6.00", currency: "GBP" } }];
    rerender(<CreateAccountModal {...props} supportedAccounts={raised} />);
    expect(screen.getByRole("checkbox")).not.toBeChecked();

    rerender(<CreateAccountModal {...props} />);
    fireEvent.click(screen.getByRole("checkbox"));
    const otherCcy = [{ ...GBP_FEE[0], monthly_maintenance_fee: { amount: "5.00", currency: "USD" } }];
    rerender(<CreateAccountModal {...props} supportedAccounts={otherCcy} />);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("ties a stablecoin account's consent to what was shown too", () => {
    const submitCreateAccount = vi.fn();
    const usdcFee = [{ currency: "USDC", rail_type: "stablecoin", fields: [], monthly_maintenance_fee: { amount: "1.00", currency: "USDC" } }];
    const props = baseProps({
      createAccountName: "Treasury",
      createAccountKind: "stablecoin",
      createAccountStablecoin: "USDC",
      createAccountNetwork: "BASE",
      supportedAccounts: usdcFee,
      feeScheduleVersion: "v3",
      submitCreateAccount,
    });
    const { rerender } = render(<CreateAccountModal {...props} />);
    fireEvent.click(screen.getByRole("checkbox"));
    rerender(<CreateAccountModal {...props} feeScheduleVersion="v4" />);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(submitCreateAccount).toHaveBeenCalledWith({ feeAcknowledged: true, feeScheduleVersion: "v4" });
  });

  it("blocks a fee-bearing open when the fee can't be read", () => {
    const onRefreshFeeInfo = vi.fn();
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountName: "Ops",
          createAccountCurrency: "GBP",
          supportedCurrencies: ["USD", "EUR", "GBP"],
          supportedAccounts: GBP_FEE,
          feeInfoStatus: "error",
          onRefreshFeeInfo,
        })}
      />,
    );
    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("We can't show this account's fee right now.");
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRefreshFeeInfo).toHaveBeenCalledTimes(1);
  });

  it("puts a failed read before 'tick the box' after a 422, even with a cached figure", () => {
    const onRefreshFeeInfo = vi.fn();
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountName: "Ops",
          createAccountCurrency: "GBP",
          supportedCurrencies: ["USD", "EUR", "GBP"],
          supportedAccounts: GBP_FEE,
          createAccountError: "This account has a monthly fee.",
          createAccountErrorCode: "account_fee_ack_required",
          feeInfoStatus: "error",
          onRefreshFeeInfo,
        })}
      />,
    );
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent("We can't show this account's fee right now.");
    expect(alerts[0]).not.toHaveTextContent(/Tick the box/);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRefreshFeeInfo).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
  });

  it("a published 0.00 fee doesn't wait for the fee read", () => {
    const zero = [{ currency: "USD", rail_type: "local_bank", fields: [], monthly_maintenance_fee: { amount: "0.00", currency: "USD" } }];
    render(
      <CreateAccountModal
        {...baseProps({ createAccountName: "Ops", createAccountCurrency: "USD", supportedAccounts: zero, feeInfoStatus: "loading" })}
      />,
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Create account" })).not.toBeDisabled();
  });

  it("with no published figure: waits for the read, opens without a box once read, blocks on a failed read", () => {
    const onRefreshFeeInfo = vi.fn();
    const props = baseProps({ createAccountName: "Ops", createAccountCurrency: "USD", feeInfoStatus: "loading", onRefreshFeeInfo });
    const { rerender } = render(<CreateAccountModal {...props} />);
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();

    rerender(<CreateAccountModal {...props} feeInfoStatus="ready" />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Create account" })).not.toBeDisabled();

    rerender(<CreateAccountModal {...props} feeInfoStatus="error" />);
    expect(screen.getByRole("alert")).toHaveTextContent("We can't show this account's fee right now. Try again shortly.");
    expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRefreshFeeInfo).toHaveBeenCalledTimes(1);
  });

  it("says who can accept the fee on a 403 account_fee_ack_not_allowed", () => {
    render(
      <CreateAccountModal
        {...baseProps({
          createAccountCurrency: "USD",
          createAccountError: "This account has a monthly fee, and only …",
          createAccountErrorCode: "account_fee_ack_not_allowed",
        })}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Only a team member who can move money (admin, finance or operator) can accept this account's monthly fee.",
    );
  });

  it("ignores a stale code once the error is cleared", () => {
    render(
      <CreateAccountModal
        {...baseProps({ createAccountCurrency: "USD", createAccountError: "", createAccountErrorCode: "account_fee_ack_required" })}
      />,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
