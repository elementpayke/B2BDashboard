// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TransactionsScreen, { type TransactionsScreenProps } from "./TransactionsScreen";

function makeProps(overrides: Partial<TransactionsScreenProps> = {}): TransactionsScreenProps {
  return {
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
    dateRange: "all",
    onDateRangeChange: vi.fn(),
    ...overrides,
  };
}

describe("TransactionsScreen", () => {
  it("opens compact advanced filters as a dismissible dialog", async () => {
    render(<TransactionsScreen {...makeProps()} />);

    const trigger = screen.getByRole("button", { name: "Filters" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Filter activity" });
    expect(within(dialog).getByRole("combobox", { name: "Currency" })).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: "Date" })).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Filter activity" })).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveFocus();
  });

  it("forwards search, status, currency and date changes", () => {
    const props = makeProps();
    render(<TransactionsScreen {...props} />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search transactions" }), {
      target: { value: "KES" },
    });
    expect(props.onSearchChange).toHaveBeenCalledWith("KES");

    const statusGroup = screen.getByRole("group", { name: "Filter transactions by status" });
    expect(within(statusGroup).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(statusGroup).getByRole("button", { name: "Incoming" }));
    expect(props.txFilters[1].select).toHaveBeenCalled();

    // Desktop inline filters (the mobile sheet is closed).
    fireEvent.change(screen.getByRole("combobox", { name: "Currency" }), { target: { value: "USD" } });
    expect(props.onCurrencyChange).toHaveBeenCalledWith("USD");
    fireEvent.change(screen.getByRole("combobox", { name: "Date" }), { target: { value: "7d" } });
    expect(props.onDateRangeChange).toHaveBeenCalledWith("7d");
  });

  it("discloses the latest-50 scope when local filters are active", () => {
    render(<TransactionsScreen {...makeProps({ usesLatestFifty: true, total: 12 })} />);

    expect(screen.getByRole("note")).toHaveTextContent(
      "Showing matches in the latest 50 transactions",
    );
    expect(screen.queryByRole("navigation", { name: "Transaction pages" })).not.toBeInTheDocument();
  });

  it("pages through server results", () => {
    const props = makeProps({ pageNumber: 2, pageCount: 4, total: 80, hasPrev: true, hasNext: true, isFetching: true });
    render(<TransactionsScreen {...props} />);

    const pager = screen.getByRole("navigation", { name: "Transaction pages" });
    expect(pager).toHaveTextContent("Page 2 of 4 · 80 total · Updating…");
    fireEvent.click(within(pager).getByRole("button", { name: "Previous page" }));
    fireEvent.click(within(pager).getByRole("button", { name: "Next page" }));
    expect(props.onPrevPage).toHaveBeenCalledTimes(1);
    expect(props.onNextPage).toHaveBeenCalledTimes(1);
  });

  it("hides the pager on an empty first page and disables Next on the last page", () => {
    const { rerender } = render(<TransactionsScreen {...makeProps()} />);
    expect(screen.queryByRole("navigation", { name: "Transaction pages" })).not.toBeInTheDocument();
    expect(screen.getByText("No transactions match this filter")).toBeInTheDocument();

    rerender(<TransactionsScreen {...makeProps({ total: 5, hasPrev: true, pageNumber: 3, pageCount: 3 })} />);
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled();
  });

  it("switches between payments and batches when bulk payouts are on", () => {
    const onViewChange = vi.fn();
    const { rerender } = render(
      <TransactionsScreen
        {...makeProps({ batches: { view: "payments", onViewChange, content: <p>Batch history</p> } })}
      />,
    );
    const toggle = screen.getByRole("group", { name: "Switch between payments and disbursement batches" });
    expect(within(toggle).getByRole("button", { name: "Payments" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Batch history")).not.toBeInTheDocument();
    fireEvent.click(within(toggle).getByRole("button", { name: "Batches" }));
    expect(onViewChange).toHaveBeenCalledWith("batches");

    rerender(
      <TransactionsScreen
        {...makeProps({ batches: { view: "batches", onViewChange, content: <p>Batch history</p> } })}
      />,
    );
    expect(screen.getByText("Batch history")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Search transactions" })).not.toBeInTheDocument();
  });

  it("has no payments/batches switch when bulk payouts are off", () => {
    render(<TransactionsScreen {...makeProps()} />);
    expect(
      screen.queryByRole("group", { name: "Switch between payments and disbursement batches" }),
    ).not.toBeInTheDocument();
  });
});
