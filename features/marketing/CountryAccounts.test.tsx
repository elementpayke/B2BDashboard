// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CountryAccounts, type CountryAccount } from "./CountryAccounts";

const ACCOUNTS: CountryAccount[] = [
  { name: "Kenya", region: "Africa", code: "KES", currency: "Kenyan shilling", flagSrc: "/ke.webp", details: ["Account number"], href: "/accounts/kes" },
  { name: "Tanzania", region: "Africa", code: "TZS", currency: "Tanzanian shilling", flagSrc: "/tz.webp", details: [] },
  { name: "Eurozone", region: "Europe", code: "EUR", currency: "euro", flagSrc: "/eu.webp", details: ["IBAN"], href: "/accounts/eur" },
];

describe("CountryAccounts", () => {
  it("shows every country with its currency, and links only where an account page exists", () => {
    render(<CountryAccounts accounts={ACCOUNTS} />);
    expect(screen.getByRole("heading", { name: "3 account currencies." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open KES account/ })).toHaveAttribute("href", "/accounts/kes");
    expect(screen.queryByRole("link", { name: /Open TZS account/ })).not.toBeInTheDocument();
    expect(screen.getAllByText("Local bank details")).toHaveLength(2);
    expect(screen.getByText("Hold and convert")).toBeInTheDocument();
  });

  it("filters by region and by search, and says when nothing matches", () => {
    render(<CountryAccounts accounts={ACCOUNTS} />);
    fireEvent.click(screen.getByRole("button", { name: "Europe" }));
    expect(screen.getByRole("button", { name: "Europe" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Kenya")).not.toBeInTheDocument();
    expect(screen.getByText("Eurozone")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.change(screen.getByLabelText("Search country or currency"), { target: { value: "tzs" } });
    expect(screen.getByText("Tanzania")).toBeInTheDocument();
    expect(screen.queryByText("Kenya")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search country or currency"), { target: { value: "zzz" } });
    expect(screen.getByText("No match")).toBeInTheDocument();
  });
});
