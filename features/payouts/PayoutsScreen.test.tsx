// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FinancialAccount } from "@/lib/services/entities";
import type { MixedPayoutBatch } from "@/lib/services/payoutBatches";
import PayoutsScreen from "./PayoutsScreen";

const api = vi.hoisted(() => ({
  preview: vi.fn(),
  confirm: vi.fn(),
  getBatch: vi.fn(),
  listBatches: vi.fn(),
  syncBatch: vi.fn(),
}));
vi.mock("@/lib/services/payoutBatches", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/payoutBatches")>();
  return { ...real, payoutBatchesApi: api, withTransientRetry: <T,>(fn: () => Promise<T>) => fn() };
});
vi.mock("@/lib/hooks/useSendCatalog", () => ({
  useSendCatalog: () => ({ data: null, isFetched: true }),
}));

const STELLAR = "GAIZK4AKUTPECFCZVLAZ47JDBMAGFXLTA465SWE7O3GXQOZ5C5O26YAW";
const accounts: FinancialAccount[] = [
  { id: "17", entityId: "pcus_1", assetType: "stablecoin", currency: "USDC", network: "Stellar", status: "active", balance: { available: "100" } },
];

const batch: MixedPayoutBatch = {
  batch_id: "42",
  status: "partially_failed",
  total_items: 2,
  stellar_item_count: 1,
  fiat_item_count: 1,
  created_at: "2026-12-12T10:00:00Z",
  finished_at: "2026-12-12T10:02:00Z",
  items: [
    { id: 1, row_index: 1, rail: "stellar", recipient_label: STELLAR, recipient_name: "Alex", amount: "5", currency: "USDC", status: "completed", tx_hash: "abcdef1234567890" },
    { id: 2, row_index: 2, rail: "mobile_money", recipient_label: "+254712345678", recipient_name: "Jane", network: "M-Pesa", amount: "1500", currency: "KES", status: "failed", failure_code: "quote_rejected" },
  ],
};

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PayoutsScreen sourceAccounts={accounts} scopeId={7} />
    </QueryClientProvider>,
  );
}

const click = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  sessionStorage.clear();
  api.listBatches.mockResolvedValue([batch]);
  api.getBatch.mockResolvedValue(batch);
});
afterEach(() => vi.clearAllMocks());

describe("PayoutsScreen", () => {
  it("lists runs with a status label and filters by tab", async () => {
    renderScreen();
    const list = await screen.findByRole("list", { name: "Payout runs" });
    expect(within(list).getByText("Run #42")).toBeTruthy();
    expect(within(list).getByText("Needs attention")).toBeTruthy();
    click(/^Completed/);
    expect(screen.getByText("Nothing here")).toBeTruthy();
  });

  it("builds a run from pasted rows and shows every problem inline", async () => {
    renderScreen();
    click("New payout run");
    click("Paste rows");
    const box = await screen.findByRole("textbox", { name: "Rows" });
    fireEvent.change(box, {
      target: {
        value: `Name\tPhone\tCountry\tNetwork\tAmount\tRef\nAlex\t${STELLAR}\t\t\t5\tA-1\nJane\t0712345678\tKE\t\tabc\tA-2`,
      },
    });
    click("Add rows");
    expect(await screen.findByText(/Added 2 payouts from your paste/)).toBeTruthy();
    // Jane's row: amount and network both reported at once.
    expect(screen.getByText(/Use a number above zero/)).toBeTruthy();
    expect(screen.getByText(/Add the network/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /1 to fix/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Review 1 payout" })).toBeTruthy();
  });

  it("reviews, sends the ready rows and opens the run", async () => {
    api.preview.mockResolvedValue({
      preview_token: "tok",
      total_items: 1,
      stellar_item_count: 1,
      fiat_item_count: 0,
      items: [{ row_index: 1, rail: "stellar", recipient_label: STELLAR, amount: "5", currency: "USDC" }],
    });
    api.confirm.mockResolvedValue({ ...batch, status: "completed", items: [batch.items[0]] });
    renderScreen();
    click("New payout run");
    fireEvent.change(screen.getByRole("textbox", { name: "Row 1 wallet, phone or account" }), { target: { value: STELLAR } });
    fireEvent.change(screen.getByRole("textbox", { name: "Row 1 amount" }), { target: { value: "5" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Row 1 reference" }), { target: { value: "INV-1" } });
    click("Review 1 payout");
    const send = await screen.findByRole("button", { name: "Send 1 payout" });
    await waitFor(() => expect((send as HTMLButtonElement).disabled).toBe(false));
    expect(api.preview).toHaveBeenCalledWith("pcus_1", "17", [expect.objectContaining({ destination: STELLAR, amount: "5" })], expect.anything());
    await act(async () => {
      fireEvent.click(send);
    });
    expect(api.confirm).toHaveBeenCalledWith("pcus_1", "17", "tok");
    expect(await screen.findByRole("heading", { name: /Run #42/ })).toBeTruthy();
  });

  it("tracks a run, explains a failure and offers to resend failed rows", async () => {
    renderScreen();
    fireEvent.click(await screen.findByText("Run #42"));
    expect(await screen.findByText("1 of 2 paid")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Jane/ }));
    expect(screen.getByText(/quote was rejected/i)).toBeTruthy();
    click("Fix and resend 1 failed");
    const phone = await screen.findByRole("textbox", { name: "Row 1 wallet, phone or account" });
    expect((phone as HTMLInputElement).value).toBe("+254712345678");
  });

  it("fails closed when runs can't load", async () => {
    api.listBatches.mockRejectedValue(new Error("Service unavailable"));
    renderScreen();
    expect(await screen.findByText("Couldn't load your runs")).toBeTruthy();
  });
});
