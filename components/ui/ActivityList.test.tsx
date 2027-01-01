// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ActivityList, { type ActivityItem } from "./ActivityList";

const item: ActivityItem = {
  id: 1,
  client: "Acme Payments",
  type: "Deposit",
  amount: "+128,040.00 KES",
  statusLabel: "Settled",
  statusIcon: "✓",
  statusColor: "var(--success)",
  statusSoft: "var(--success-tint)",
  dateLabel: "Today, 14:32",
  meta: "Today, 14:32 · Ref invoice-17",
  openDetail: vi.fn(),
};

describe("ActivityList", () => {
  it("gives each transaction a human-readable accessible name", () => {
    render(
      <ActivityList
        title="Transactions"
        items={[item]}
        columns="transactions"
        showHeader={false}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Acme Payments, Deposit, +128,040.00 KES, Settled",
      }),
    ).toBeInTheDocument();
  });

  it("renders the five-column transaction contract", () => {
    const { container } = render(
      <ActivityList
        title="Transactions"
        items={[item]}
        columns="transactions"
        showHeader={false}
      />,
    );

    expect(container.querySelector(".ep-activity__table-head")?.textContent).toContain(
      "PaymentTypeAmountStatusDate",
    );
    expect(screen.getAllByText("Today, 14:32").length).toBeGreaterThan(0);
  });

  it("exposes sortable column headers with aria-sort when given a sort handler", () => {
    const onSortChange = vi.fn();
    render(
      <ActivityList
        title="Transactions"
        items={[item]}
        columns="transactions"
        showHeader={false}
        sort={{ key: "amount", direction: "asc" }}
        onSortChange={onSortChange}
      />,
    );

    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent?.replace(/[↑↓↕]/g, ""))).toEqual([
      "Payment",
      "Type",
      "Amount",
      "Status",
      "Date",
    ]);
    expect(screen.getByRole("columnheader", { name: "Amount" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    expect(screen.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "none");

    fireEvent.click(screen.getByRole("button", { name: "Status" }));
    expect(onSortChange).toHaveBeenCalledWith("status");
  });

  it("keeps the static head hidden from assistive tech without a sort handler", () => {
    const { container } = render(
      <ActivityList title="Transfers" items={[item]} columns="transactions" showHeader={false} />,
    );

    expect(container.querySelector(".ep-activity__table-head")).toHaveAttribute("aria-hidden");
    expect(screen.queryByRole("columnheader")).not.toBeInTheDocument();
  });
});
