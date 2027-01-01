// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import AccountFeesScreen from "./AccountFeesScreen";
import { BILLING, EMPTY_BILLING } from "./fixtures";

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/services/accountFees", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/accountFees")>();
  return { ...real, accountFeesApi: api };
});

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AccountFeesScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("AccountFeesScreen", () => {
  it("shows skeletons while loading", () => {
    api.get.mockReturnValue(new Promise(() => {}));
    renderScreen();
    expect(screen.getByLabelText("Loading account fees")).toBeInTheDocument();
    expect(screen.queryByText("This month")).toBeNull();
  });

  it("shows this month's fee per account with totals per currency", async () => {
    api.get.mockResolvedValue(BILLING);
    renderScreen();
    const current = (await screen.findByText("This month")).closest("section")!;
    expect(within(current).getByText(/Main EUR/)).toBeInTheDocument();
    expect(within(current).getByText(/Payroll USD/)).toBeInTheDocument();
    expect(within(current).getAllByText("Monthly maintenance fee")).toHaveLength(3);
    const totals = within(current).getByLabelText("Total this month by currency");
    expect(totals).toHaveTextContent("2.00EUR");
    expect(totals).toHaveTextContent("4.00USD");
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it("shows each account's monthly fee, not a prorated amount", async () => {
    api.get.mockResolvedValue({
      ...BILLING,
      current: { ...BILLING.current, lines: [{ ...BILLING.current.lines[0], monthlyFee: "2.00", amount: "1.16" }] },
    });
    renderScreen();
    const current = (await screen.findByText("This month")).closest("section")!;
    expect(within(current).getByRole("listitem")).toHaveTextContent("2.00EUR");
    expect(within(current).getByRole("listitem")).not.toHaveTextContent("1.16");
  });

  it("says the banking partner charges the fee, never that we take it or when", async () => {
    api.get.mockResolvedValue(BILLING);
    renderScreen();
    await screen.findByText("This month");
    expect(
      screen.getByText(
        "Each currency account has a monthly maintenance fee, charged to that account by our banking partner. No subscription.",
      ),
    ).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/taken from|next month|past due|overdue|waived|not collected|days/i);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows an empty state when there are no currency accounts", async () => {
    api.get.mockResolvedValue(EMPTY_BILLING);
    renderScreen();
    expect(await screen.findByText("No account fees yet")).toBeInTheDocument();
    expect(screen.queryByText("This month")).toBeNull();
  });

  it("fails closed on an error: no figures, a retry", async () => {
    api.get.mockRejectedValueOnce(new ApiRequestError("Account fees are unavailable.", 502, { code: "account_fees_unavailable" }));
    renderScreen();
    expect(await screen.findByText("Couldn't load account fees")).toBeInTheDocument();
    expect(screen.queryByText(/0\.00/)).toBeNull();
    expect(screen.queryByText("This month")).toBeNull();
    api.get.mockResolvedValueOnce(BILLING);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("This month")).toBeInTheDocument();
  });

  it("treats any other 404 as an error, not 'not set up'", async () => {
    api.get.mockRejectedValueOnce(new ApiRequestError("Not Found", 404, null));
    renderScreen();
    expect(await screen.findByText("Couldn't load account fees")).toBeInTheDocument();
  });

  it("treats 404 account_fees_not_set_up as not set up yet and 403 as no access", async () => {
    api.get.mockRejectedValueOnce(new ApiRequestError("Account fees aren't set up for this business yet.", 404, { code: "account_fees_not_set_up" }));
    const { unmount } = renderScreen();
    expect(await screen.findByText("No account fees yet")).toBeInTheDocument();
    unmount();
    api.get.mockRejectedValueOnce(new ApiRequestError("Account fees are only available to business accounts.", 403, { code: "account_fees_forbidden" }));
    renderScreen();
    expect(await screen.findByText("You can't view account fees")).toBeInTheDocument();
  });

  it("renders account names as text, never markup", async () => {
    api.get.mockResolvedValue({
      ...BILLING,
      current: {
        ...BILLING.current,
        lines: [{ ...BILLING.current.lines[0], accountName: "<img src=x onerror=alert(1)>" }],
      },
    });
    renderScreen();
    expect(await screen.findByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });
});
