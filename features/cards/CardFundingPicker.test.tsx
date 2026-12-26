// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CardFundingPicker, {
  buildCardFundingOptions,
  cardFundingReason,
  type CardFundingAccount,
} from "./CardFundingPicker";

const ACCOUNTS: CardFundingAccount[] = [
  { id: "29", label: "kes Bank Account (KES)", currency: "KES", balanceAmount: 1200, flagUrl: "https://flagcdn.com/w80/ke.png" },
  { id: "22", label: "usd Bank Account (USD)", currency: "USD", balanceAmount: 2.17, flagUrl: "https://flagcdn.com/w80/us.png" },
  { id: "19", label: "USDC · Base", currency: "USDC", balanceAmount: 15, network: "Base" },
  { id: "31", label: "usd Savings (USD)", currency: "USD", balanceAmount: 0, flagUrl: "https://flagcdn.com/w80/us.png" },
];
const ELIGIBLE = new Set(["22"]);

describe("cardFundingReason", () => {
  it("explains why each kind of account can't fund a card", () => {
    expect(cardFundingReason(ACCOUNTS[1], true)).toBeNull();
    expect(cardFundingReason(ACCOUNTS[0], false)).toBe("Cards spend USD · convert KES to USD first");
    expect(cardFundingReason(ACCOUNTS[2], false)).toMatch(/Stablecoin · convert USDC to USD/);
    expect(cardFundingReason(ACCOUNTS[3], false)).toBe("This USD account isn't active yet");
  });
});

describe("buildCardFundingOptions", () => {
  it("lists usable accounts first and disables the rest with a reason", () => {
    const options = buildCardFundingOptions(ACCOUNTS, ELIGIBLE);
    expect(options.map((o) => o.value)).toEqual(["22", "29", "19", "31"]);
    expect(options[0]).toMatchObject({ disabled: false, description: undefined, eligible: true });
    expect(options.slice(1).every((o) => o.disabled && o.description)).toBe(true);
  });

  it("makes currency and network searchable", () => {
    const [, , usdc] = buildCardFundingOptions(ACCOUNTS, ELIGIBLE);
    expect(usdc.keywords).toContain("USDC");
    expect(usdc.keywords).toContain("Base");
  });
});

describe("CardFundingPicker", () => {
  it("shows the chosen account's name and balance on the trigger", () => {
    render(<CardFundingPicker accounts={ACCOUNTS} eligibleIds={ELIGIBLE} value="22" onChange={vi.fn()} />);
    const trigger = screen.getByRole("button", { name: /funded from/i });
    expect(trigger).toHaveTextContent("usd Bank Account (USD)");
    expect(trigger).toHaveTextContent("2.17");
  });

  it("lists every account but only lets the USD one be picked", async () => {
    const onChange = vi.fn();
    render(<CardFundingPicker accounts={ACCOUNTS} eligibleIds={ELIGIBLE} value="22" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /funded from/i }));
    const list = await screen.findByRole("listbox");
    const kes = within(list).getByRole("option", { name: /kes bank account/i });
    expect(kes).toHaveAttribute("aria-disabled", "true");
    expect(kes).toHaveTextContent("convert KES to USD first");
    fireEvent.click(kes);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(within(list).getByRole("option", { name: /usd bank account/i }));
    expect(onChange).toHaveBeenCalledWith("22");
  });

  it("is disabled when no account can fund a card", () => {
    render(<CardFundingPicker accounts={ACCOUNTS} eligibleIds={new Set()} value="" onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /funded from/i })).toBeDisabled();
  });
});
