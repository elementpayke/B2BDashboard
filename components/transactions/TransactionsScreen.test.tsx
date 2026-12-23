// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TransactionsScreen from "./TransactionsScreen";

const baseProps = {
  txFilters: [
    { key: "all", label: "All", select: vi.fn(), active: true },
    { key: "incoming", label: "Incoming", select: vi.fn(), active: false },
  ],
  filteredTransactions: [],
  emptyLabel: "No transactions match this filter",
  pageNumber: 1,
  pageCount: 1,
  total: 0,
  hasNext: false,
  hasPrev: false,
  onNextPage: vi.fn(),
  onPrevPage: vi.fn(),
  search: "",
  onSearchChange: vi.fn(),
  currency: "all",
  currencyOptions: ["KES", "USD"],
  onCurrencyChange: vi.fn(),
  dateRange: "all" as const,
  onDateRangeChange: vi.fn(),
};

describe("TransactionsScreen", () => {
  it("opens compact advanced filters as a dismissible dialog", () => {
    render(<TransactionsScreen {...baseProps} />);

    const trigger = screen.getByRole("button", { name: "Filters" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Filter activity" });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: "Currency" })).toBeInTheDocument();
    const close = within(dialog).getByRole("button", { name: "Close filters" });
    const date = within(dialog).getByRole("combobox", { name: "Date" });
    expect(close).toHaveFocus();

    date.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(close).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Filter activity" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("discloses the latest-50 scope when local filters are active", () => {
    render(<TransactionsScreen {...baseProps} usesLatestFifty />);

    expect(screen.getByRole("note")).toHaveTextContent(
      "Showing matches in the latest 50 transactions",
    );
    expect(screen.queryByRole("navigation", { name: "Transaction pages" })).not.toBeInTheDocument();
  });

  describe("column sorting", () => {
    const tx = (client: string, amount: string, amountFiat: string, createdAt: string) => ({
      id: client,
      client,
      type: "Deposit",
      amount,
      amount_fiat: amountFiat,
      direction: amount.startsWith("−") ? "out" : "in",
      statusLabel: "Completed",
      statusColor: "var(--positive)",
      statusSoft: "var(--positive-tint)",
      created_at: createdAt,
      openDetail: vi.fn(),
    });
    // Newest-first, as DashboardApp hands them over.
    const rows = [
      tx("Charlie", "+9.00 KES", "9", "2026-12-23T10:00:00Z"),
      tx("alpha", "−100.00 KES", "100", "2026-12-22T10:00:00Z"),
      tx("Bravo", "+20.00 USDC", "20", "2026-12-21T10:00:00Z"),
    ];
    const rowOrder = () =>
      screen
        .getAllByRole("listitem")
        .map((li) => within(li).getByRole("button").getAttribute("aria-label")?.split(",")[0]);

    it("defaults to the caller's newest-first order", () => {
      render(<TransactionsScreen {...baseProps} filteredTransactions={rows} total={3} />);

      expect(rowOrder()).toEqual(["Charlie", "alpha", "Bravo"]);
      expect(screen.getByRole("columnheader", { name: "Date" })).toHaveAttribute(
        "aria-sort",
        "descending",
      );
    });

    it("sorts by a new column with its default direction, then toggles", () => {
      render(<TransactionsScreen {...baseProps} filteredTransactions={rows} total={3} />);

      fireEvent.click(screen.getByRole("button", { name: "Amount" }));
      expect(rowOrder()).toEqual(["Bravo", "Charlie", "alpha"]);
      expect(screen.getByRole("columnheader", { name: "Amount" })).toHaveAttribute(
        "aria-sort",
        "descending",
      );
      expect(screen.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "none");

      fireEvent.click(screen.getByRole("button", { name: "Amount" }));
      expect(rowOrder()).toEqual(["alpha", "Charlie", "Bravo"]);
      expect(screen.getByRole("columnheader", { name: "Amount" })).toHaveAttribute(
        "aria-sort",
        "ascending",
      );

      fireEvent.click(screen.getByRole("button", { name: "Payment" }));
      expect(rowOrder()).toEqual(["alpha", "Bravo", "Charlie"]);
    });

    it("is keyboard operable", async () => {
      const user = userEvent.setup();
      render(<TransactionsScreen {...baseProps} filteredTransactions={rows} total={3} />);

      screen.getByRole("button", { name: "Date" }).focus();
      await user.keyboard("{Enter}");
      expect(rowOrder()).toEqual(["Bravo", "alpha", "Charlie"]);
      await user.keyboard(" ");
      expect(rowOrder()).toEqual(["Charlie", "alpha", "Bravo"]);
    });

    it("keeps the chosen sort when the filtered rows change", () => {
      const { rerender } = render(
        <TransactionsScreen {...baseProps} filteredTransactions={rows} total={3} />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Payment" }));

      rerender(
        <TransactionsScreen {...baseProps} filteredTransactions={rows.slice(0, 2)} total={2} />,
      );
      expect(rowOrder()).toEqual(["alpha", "Charlie"]);
    });
  });
});
