// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import AccountFeesScreen from "./AccountFeesScreen";
import { DRY_RUN_BILLING, EMPTY_BILLING, LIVE_BILLING, NOT_BILLED, OFF_BILLING, PAST_DUE_BILLING } from "./fixtures";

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
    expect(screen.queryByText("This month so far")).toBeNull();
  });

  it("shows this month per account with totals per currency, and the fee day from the API", async () => {
    api.get.mockResolvedValue(LIVE_BILLING);
    renderScreen();
    const current = (await screen.findByText("This month so far")).closest("section")!;
    expect(within(current).getByText(/Main EUR/)).toBeInTheDocument();
    expect(within(current).getByText(/18 of 31 days/)).toBeInTheDocument();
    expect(within(current).getByText(/Whole month \(31 days\)/)).toBeInTheDocument();
    const totals = within(current).getByLabelText("Total so far by currency");
    expect(totals).toHaveTextContent("1.16EUR");
    expect(totals).toHaveTextContent("3.00USD");
    expect(screen.getByText(/taken from that account on the 5th of the next month\. No subscription\./)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(api.get).toHaveBeenCalledWith(6);
  });

  it("lists past months with a status and expands to each line's status", async () => {
    api.get.mockResolvedValue(LIVE_BILLING);
    renderScreen();
    const october = await screen.findByRole("button", { name: /^October 2026/ });
    expect(within(october).getByText("Some not taken")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^November 2026/ })).toHaveTextContent("Paid");
    expect(october).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(october);
    expect(october).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(october.getAttribute("aria-controls")!)!;
    expect(within(panel).getByText("Couldn't take")).toBeInTheDocument();
    expect(within(panel).getByText("Paid")).toBeInTheDocument();
  });

  it("warns when a fee is past due and says money still moves", async () => {
    api.get.mockResolvedValue(PAST_DUE_BILLING);
    renderScreen();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("An account fee is past due");
    expect(alert).toHaveTextContent("Opening new accounts and new cards is paused");
    expect(alert).toHaveTextContent("Sending, receiving and withdrawing still work");
    expect(alert).toHaveTextContent("5 January 2027");
  });

  it("says dry-run bills are previews", async () => {
    api.get.mockResolvedValue(DRY_RUN_BILLING);
    renderScreen();
    expect(await screen.findByRole("status")).toHaveTextContent("These bills are previews. Nothing is charged yet.");
    expect(screen.getByRole("button", { name: /^November 2026/ })).toHaveTextContent("Preview");
  });

  it("says fees aren't charged yet when billing is off, and still shows the estimate", async () => {
    api.get.mockResolvedValue(OFF_BILLING);
    renderScreen();
    expect(await screen.findByRole("status")).toHaveTextContent("Account fees aren't being charged yet.");
    expect(screen.getByText("This month so far")).toBeInTheDocument();
    expect(screen.getByText("No past bills yet.")).toBeInTheDocument();
  });

  it("shows an empty state when there is nothing to bill", async () => {
    api.get.mockResolvedValue(EMPTY_BILLING);
    renderScreen();
    expect(await screen.findByText("No account fees yet")).toBeInTheDocument();
    expect(screen.queryByText("This month so far")).toBeNull();
  });

  it("fails closed on an error: no figures, a retry", async () => {
    api.get.mockRejectedValueOnce(new ApiRequestError("Account fees are unavailable.", 502, { code: "account_fees_unavailable" }));
    renderScreen();
    expect(await screen.findByText("Couldn't load account fees")).toBeInTheDocument();
    expect(screen.queryByText(/0\.00/)).toBeNull();
    expect(screen.queryByText("This month so far")).toBeNull();
    api.get.mockResolvedValueOnce(LIVE_BILLING);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("This month so far")).toBeInTheDocument();
  });

  it("says fees aren't charged for the business when billed is false, with no estimate", async () => {
    api.get.mockResolvedValue(NOT_BILLED);
    renderScreen();
    expect(await screen.findByRole("status")).toHaveTextContent("Account fees aren’t being charged for your business yet.");
    expect(screen.queryByText("This month so far")).toBeNull();
    expect(screen.queryByText(/0\.00/)).toBeNull();
    const august = screen.getByRole("button", { name: /^August 2026/ });
    expect(within(august).getByText("Not collected")).toBeInTheDocument();
    fireEvent.click(august);
    const panel = document.getElementById(august.getAttribute("aria-controls")!)!;
    expect(within(panel).getByText("Not collected")).toBeInTheDocument();
  });

  it("shows the backend's line label when it sends one", async () => {
    api.get.mockResolvedValue({
      ...LIVE_BILLING,
      history: [{ ...LIVE_BILLING.history[0], lines: [{ ...LIVE_BILLING.history[0].lines[0], status: "pending", statusLabel: "Due" }] }],
    });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /^November 2026/ }));
    expect(screen.getByText("Due")).toBeInTheDocument();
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
      ...LIVE_BILLING,
      current: {
        ...LIVE_BILLING.current,
        lines: [{ ...LIVE_BILLING.current.lines[0], accountName: "<img src=x onerror=alert(1)>" }],
      },
    });
    renderScreen();
    expect(await screen.findByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });
});
