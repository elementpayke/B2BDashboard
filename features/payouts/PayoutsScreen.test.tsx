// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyPerson, type Run } from "@/lib/services/sendToMany";
import { loadDraft, saveDraft } from "./draft";
import PayoutsScreen, { peopleFromFailed } from "./PayoutsScreen";
import RunDetail from "./RunDetail";
import type { FundingSource } from "./sources";

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  sync: vi.fn(),
  exportRun: vi.fn(),
  receipt: vi.fn(),
  preview: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock("@/lib/services/sendToMany", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/sendToMany")>();
  return { ...real, sendToManyApi: { ...real.sendToManyApi, ...api } };
});
const saved = vi.hoisted(() => ({ saveBlob: vi.fn(), shareOrSave: vi.fn() }));
vi.mock("./download", () => saved);

const STELLAR: FundingSource = {
  kind: "stablecoin",
  entityId: "pcus_1",
  accountId: "acc_usdc",
  currency: "USDC",
  network: "Stellar",
  label: "USDC · Stellar",
  available: "25000.00",
  isDefault: true,
};

const item = (over: Partial<Run["items"][number]>): Run["items"][number] => ({
  id: 1,
  rowIndex: 1,
  rail: "mobile_money",
  recipientLabel: "+254711111111",
  recipientName: "Jane Wanjiru",
  amount: "1500",
  currency: "KES",
  status: "completed",
  txHash: null,
  failureCode: null,
  lastError: null,
  countryCode: "KE",
  reference: "INV-1",
  debitAmount: "11.66",
  debitCurrency: "USDC",
  rate: "129.2",
  sendId: null,
  merchantOrderId: 5,
  receiptNo: "MBK-77-001",
  completedAt: "2026-12-12T09:05:00Z",
  ...over,
});

const RUN: Run = {
  id: "77",
  status: "partial",
  label: "December contractors",
  sourceKind: "stellar_usdc",
  sourceCurrency: "USDC",
  sourceNetwork: "STELLAR",
  totalDebit: "19.45",
  totalFee: "0.10",
  totalItems: 2,
  createdAt: "2026-12-12T09:00:00Z",
  finishedAt: "2026-12-12T09:06:00Z",
  counts: { pending: 0, processing: 0, completed: 1, failed: 1 },
  items: [
    item({}),
    item({ id: 2, rowIndex: 2, recipientName: "Ama Mensah", recipientLabel: "+233241111111", countryCode: "GH", amount: "300", currency: "GHS", status: "failed", failureCode: "quote_rejected", receiptNo: "MBK-77-002", completedAt: null }),
  ],
};

function wrap(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.clearAllMocks());

describe("PayoutsScreen", () => {
  it("explains what to do when there's no account to pay from", () => {
    wrap(<PayoutsScreen sources={[]} scopeId="biz_1" />);
    expect(screen.getByText("No account to pay from yet")).toBeTruthy();
  });

  it("lists payments for the default (Stellar) account and opens one", async () => {
    api.list.mockResolvedValue([RUN]);
    api.get.mockResolvedValue(RUN);
    wrap(<PayoutsScreen sources={[STELLAR]} scopeId="biz_1" />);
    expect(api.list).toHaveBeenCalledWith("pcus_1", "acc_usdc");
    fireEvent.click(await screen.findByRole("button", { name: /December contractors/ }));
    expect(await screen.findByRole("heading", { name: "December contractors" })).toBeTruthy();
    expect(screen.getByText("1 of 2")).toBeTruthy();
  });

  it("shows an error state, never fake data, when payments can't load", async () => {
    api.list.mockRejectedValue(new Error("Mboka is unavailable."));
    wrap(<PayoutsScreen sources={[STELLAR]} scopeId="biz_1" />);
    expect(await screen.findByText("We couldn’t load your payments")).toBeTruthy();
  });

  it("offers to continue or discard an unsent draft", async () => {
    api.list.mockResolvedValue([]);
    saveDraft("biz_1", { label: "Payroll", people: peopleFromFailed(RUN) });
    wrap(<PayoutsScreen sources={[STELLAR]} scopeId="biz_1" />);
    expect(screen.getByText("Draft · 1 person · not sent")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    // Asks first; keeping the draft leaves it in place.
    expect(await screen.findByRole("dialog", { name: "Discard this draft?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep draft" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Draft · 1 person · not sent")).toBeTruthy();
    expect(loadDraft("biz_1")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    fireEvent.click(await screen.findByRole("button", { name: "Discard draft" }));
    await waitFor(() => expect(screen.queryByText(/Draft ·/)).toBeNull());
    expect(loadDraft("biz_1")).toBeNull();
  });

  it("hides an old draft that only holds blank rows", () => {
    api.list.mockResolvedValue([]);
    saveDraft("biz_1", { label: "Payment", people: [emptyPerson(), emptyPerson(), emptyPerson()] });
    wrap(<PayoutsScreen sources={[STELLAR]} scopeId="biz_1" />);
    expect(screen.queryByText(/Draft ·/)).toBeNull();
  });

  it("opens the flow straight away from Home", () => {
    api.list.mockResolvedValue([]);
    wrap(<PayoutsScreen sources={[STELLAR]} scopeId="biz_1" startOpen />);
    expect(screen.getByRole("heading", { name: "Who’s getting paid?" })).toBeTruthy();
  });
});

describe("RunDetail", () => {
  it("filters people and explains failures in plain words", async () => {
    api.get.mockResolvedValue(RUN);
    wrap(<RunDetail source={STELLAR} runId="77" onBack={vi.fn()} />);
    await screen.findByRole("heading", { name: "December contractors" });
    fireEvent.click(screen.getByRole("button", { name: "Failed 1" }));
    expect(screen.queryByText("Jane Wanjiru")).toBeNull();
    expect(screen.getByText(/rejected. Check the phone number/)).toBeTruthy();
  });

  it("downloads the PDF statement", async () => {
    api.get.mockResolvedValue(RUN);
    const blob = new Blob(["%PDF"]);
    api.exportRun.mockResolvedValue({ blob, filename: "mboka-run-77.pdf" });
    wrap(<RunDetail source={STELLAR} runId="77" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(saved.saveBlob).toHaveBeenCalledWith(blob, "mboka-run-77.pdf"));
    expect(api.exportRun).toHaveBeenCalledWith("pcus_1", "acc_usdc", "77", "pdf");
  });

  it("opens a paid person's receipt with share and download", async () => {
    api.get.mockResolvedValue(RUN);
    const blob = new Blob(["%PDF"]);
    api.receipt.mockResolvedValue({ blob, filename: null });
    wrap(<RunDetail source={STELLAR} runId="77" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Jane Wanjiru/ }));
    expect(await screen.findByText("Receipt MBK-77-001")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(saved.shareOrSave).toHaveBeenCalledWith(blob, "mboka-receipt-MBK-77-001.pdf", "Payment to Jane Wanjiru"));
    expect(api.receipt).toHaveBeenCalledWith("pcus_1", "acc_usdc", "77", 1);
  });

  it("offers to send again to the people who failed once nothing is moving", async () => {
    api.get.mockResolvedValue(RUN);
    const onRetryFailed = vi.fn();
    wrap(<RunDetail source={STELLAR} runId="77" onBack={vi.fn()} onRetryFailed={onRetryFailed} />);
    fireEvent.click(await screen.findByRole("button", { name: "Send again to 1 failed" }));
    expect(onRetryFailed).toHaveBeenCalledWith(RUN);
    expect(peopleFromFailed(RUN)).toEqual([expect.objectContaining({ name: "Ama Mensah", destination: "+233241111111", country: "GH", amount: "300", currency: "GHS" })]);
  });
});
