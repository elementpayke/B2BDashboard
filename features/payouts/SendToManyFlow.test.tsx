// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Person } from "@/lib/services/sendToMany";
import { loadDraft } from "./draft";
import SendToManyFlow, { ONE_BY_ONE_LIMIT, pctClass } from "./SendToManyFlow";
import type { FundingSource } from "./sources";

const api = vi.hoisted(() => ({
  preview: vi.fn(),
  confirm: vi.fn(),
  get: vi.fn(),
  sync: vi.fn(),
  list: vi.fn(),
}));
vi.mock("@/lib/services/sendToMany", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/sendToMany")>();
  return { ...real, sendToManyApi: { ...real.sendToManyApi, ...api } };
});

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
const KES: FundingSource = { ...STELLAR, kind: "fiat", accountId: "acc_kes", currency: "KES", network: null, label: "KES account", available: "1250000", isDefault: false };

let seq = 0;
const person = (over: Partial<Person> = {}): Person => ({
  id: `p${++seq}`,
  name: "Jane Wanjiru",
  destination: "+254711111111",
  country: "KE",
  network: "M-Pesa",
  amount: "1500",
  currency: "KES",
  reference: "",
  ...over,
});

const PREVIEW = {
  token: "tok_1",
  label: "December contractors",
  readyCount: 2,
  errorCount: 0,
  totals: { currency: "USDC", totalDebit: "19.45", totalFee: "0.10", complete: true, covered: true, shortfall: "0" },
  items: [
    { rowIndex: 1, status: "ready", recipientName: "Jane Wanjiru", recipientLabel: "+254711111111", amount: "1500", currency: "KES", fee: "0.05", receiveAmount: "1500", receiveCurrency: "KES", rate: "129.2", destinationName: "M-Pesa", error: null },
    { rowIndex: 2, status: "ready", recipientName: "Ama Mensah", recipientLabel: "+233241111111", amount: "300", currency: "GHS", fee: "0.05", receiveAmount: "300", receiveCurrency: "GHS", rate: "15.6", destinationName: "MTN", error: null },
  ],
};

const RUN = {
  id: "77",
  status: "processing",
  label: "December contractors",
  sourceKind: "stellar_usdc",
  sourceCurrency: "USDC",
  sourceNetwork: "STELLAR",
  totalDebit: "19.45",
  totalFee: "0.10",
  totalItems: 2,
  createdAt: "2026-12-12T09:00:00Z",
  finishedAt: null,
  counts: { pending: 0, processing: 1, completed: 1, failed: 0 },
  items: [
    { id: 1, rowIndex: 1, rail: "mobile_money", recipientLabel: "+254711111111", recipientName: "Jane Wanjiru", amount: "1500", currency: "KES", status: "completed" },
    { id: 2, rowIndex: 2, rail: "mobile_money", recipientLabel: "+233241111111", recipientName: "Ama Mensah", amount: "300", currency: "GHS", status: "processing" },
  ],
};

function renderFlow(props: Partial<React.ComponentProps<typeof SendToManyFlow>> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const onClose = vi.fn();
  const onFollow = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <SendToManyFlow sources={[STELLAR, KES]} initialSource={STELLAR} scopeId="biz_1" onClose={onClose} onFollow={onFollow} {...props} />
    </QueryClientProvider>,
  );
  return { onClose, onFollow };
}

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.clearAllMocks());

describe("SendToManyFlow", () => {
  it("adds people from pasted spreadsheet rows", async () => {
    renderFlow();
    fireEvent.click(screen.getByRole("button", { name: "Paste rows" }));
    fireEvent.change(screen.getByLabelText("Rows"), {
      target: { value: "name,phone,country,network,amount,currency\nJane Wanjiru,+254711111111,KE,M-Pesa,1500,KES\nAma Mensah,+233241111111,GH,MTN,300,GHS" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add these people" }));
    expect(await screen.findByRole("heading", { name: "2 people" })).toBeTruthy();
    expect(screen.getByText(/Added 2 people from your paste/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue with 2 people" })).toBeTruthy();
  });

  it("refuses Excel files with a clear way forward", async () => {
    renderFlow();
    const input = screen.getByLabelText("Upload a payroll file");
    fireEvent.change(input, { target: { files: [new File(["x"], "payroll.xlsx")] } });
    expect(await screen.findByText(/Save the sheet as CSV/)).toBeTruthy();
  });

  it("walks through a few fixes one at a time and offers the suggested country", async () => {
    renderFlow({ initialPeople: [person(), person({ name: "Peter Otieno", country: "" })] });
    fireEvent.click(screen.getByRole("button", { name: /1 person needs a fix/ }));
    expect(screen.getByText("Fix 1 of 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Use KE ✓" }));
    fireEvent.click(screen.getByRole("button", { name: "Save and next" }));
    // Everyone fixed: straight to the amount step.
    expect(await screen.findByRole("heading", { name: "How much?" })).toBeTruthy();
  });

  it("asks for a missing mobile money network with one-tap picks", async () => {
    renderFlow({ initialPeople: [person({ name: "Musa Bello", network: "" })] });
    fireEvent.click(screen.getByRole("button", { name: /1 person needs a fix/ }));
    expect(screen.getByRole("heading", { name: "Which network is Musa on?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Airtel Money" }));
    expect((screen.getByLabelText("Mobile money network") as HTMLInputElement).value).toBe("Airtel Money");
    fireEvent.click(screen.getByRole("button", { name: "Save and next" }));
    expect(await screen.findByRole("heading", { name: "How much?" })).toBeTruthy();
  });

  it("shows one amount + currency pair when both are missing", () => {
    renderFlow({ initialPeople: [person({ amount: "", currency: "" })] });
    fireEvent.click(screen.getByRole("button", { name: /1 person needs a fix/ }));
    expect(screen.getAllByLabelText("Amount")).toHaveLength(1);
    expect(screen.getAllByLabelText("Currency")).toHaveLength(1);
  });

  it("starts typing in with one clean row and nothing flagged", () => {
    renderFlow();
    fireEvent.click(screen.getByRole("button", { name: "Type them in" }));
    expect(screen.getByRole("heading", { name: "Who are you paying?" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Remove/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Needs fixing 0" })).toBeTruthy();
    expect(screen.queryByText("Add a phone number or a wallet address.")).toBeNull();
    // Trying to continue shows what's missing.
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("button", { name: "Needs fixing 1" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Add a phone number or a wallet address.")).toBeTruthy();
  });

  it("flags a typed-in row only once it's touched", () => {
    renderFlow();
    fireEvent.click(screen.getByRole("button", { name: "Type them in" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a person" }));
    fireEvent.change(screen.getAllByLabelText("Name")[0], { target: { value: "Jane Wanjiru" } });
    expect(screen.getByRole("heading", { name: "All 2 people" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Needs fixing 1" })).toBeTruthy();
    expect(screen.getAllByText("Add a phone number or a wallet address.")).toHaveLength(1);
  });

  it("picks country, network and currency from lists in the table", () => {
    renderFlow();
    fireEvent.click(screen.getByRole("button", { name: "Type them in" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Jane Wanjiru" } });
    fireEvent.change(screen.getByLabelText("Phone or wallet"), { target: { value: "+254711111111" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "1500" } });
    fireEvent.click(screen.getByRole("button", { name: /^Country:/ }));
    fireEvent.click(screen.getByRole("option", { name: "Kenya" }));
    fireEvent.click(screen.getByRole("button", { name: /^Network or chain:/ }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["M-Pesa", "Airtel Money"]);
    fireEvent.click(screen.getByRole("option", { name: "M-Pesa" }));
    fireEvent.click(screen.getByRole("button", { name: /^Currency:/ }));
    // Local currency first, then the funding accounts'.
    expect(screen.getAllByRole("option").slice(0, 2).map((o) => o.textContent)).toEqual(["KES", "USDC"]);
    fireEvent.click(screen.getByRole("option", { name: "KES" }));
    expect(screen.getByRole("button", { name: "Continue with 1 person" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Country" })).toBeNull();
  });

  it("doesn't save a draft for blank rows", async () => {
    vi.useFakeTimers();
    try {
      renderFlow();
      fireEvent.click(screen.getByRole("button", { name: "Type them in" }));
      vi.advanceTimersByTime(1000);
      expect(loadDraft("biz_1")).toBeNull();
      fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Jane" } });
      fireEvent.click(screen.getByRole("button", { name: "Add a person" }));
      vi.advanceTimersByTime(1000);
      expect(loadDraft("biz_1")?.people.map((p) => p.name)).toEqual(["Jane"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it(`opens the table when more than ${ONE_BY_ONE_LIMIT} people need fixing`, () => {
    const broken = Array.from({ length: ONE_BY_ONE_LIMIT + 1 }, (_, i) => person({ name: `P${i}`, amount: "" }));
    renderFlow({ initialPeople: [person(), ...broken] });
    fireEvent.click(screen.getByRole("button", { name: /people need a fix/ }));
    expect(screen.getByRole("heading", { name: `All ${broken.length + 1} people` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Needs fixing ${broken.length}` }).getAttribute("aria-pressed")).toBe("true");
  });

  it("prices with the default Stellar account, then re-prices when the account changes", async () => {
    api.preview.mockResolvedValue(PREVIEW);
    renderFlow({ initialPeople: [person(), person({ name: "Ama Mensah", destination: "+233241111111", country: "GH", network: "MTN", amount: "300", currency: "GHS" })] });
    fireEvent.click(screen.getByRole("button", { name: "Continue with 2 people" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalledTimes(1));
    expect(api.preview.mock.calls[0][0]).toMatchObject({ entityId: "pcus_1", accountId: "acc_usdc" });
    expect(api.preview.mock.calls[0][0].idempotencyKey).toMatch(/^mboka-run-/);
    expect(await screen.findByText("Fees included:")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Pay from/ }));
    fireEvent.click(screen.getByRole("tab", { name: "Fiat" }));
    fireEvent.click(screen.getByRole("option", { name: /KES account/ }));
    await waitFor(() => expect(api.preview).toHaveBeenCalledTimes(2));
    expect(api.preview.mock.calls[1][0]).toMatchObject({ accountId: "acc_kes" });
  });

  it("blocks continuing when the account is short", async () => {
    api.preview.mockResolvedValue({ ...PREVIEW, totals: { ...PREVIEW.totals, covered: false, shortfall: "4.20" } });
    renderFlow({ initialPeople: [person()] });
    fireEvent.click(screen.getByRole("button", { name: "Continue with 1 person" }));
    expect(await screen.findByText(/you’re/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Continue" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("needs a tick before sending when people are left out, then sends once and shows progress", async () => {
    api.preview.mockResolvedValue({ ...PREVIEW, errorCount: 1, items: [...PREVIEW.items, { rowIndex: 3, status: "error", recipientName: "X", recipientLabel: "+1", amount: "1", currency: "KES", error: "No network" }] });
    api.confirm.mockResolvedValue(RUN);
    api.get.mockResolvedValue(RUN);
    const { onFollow } = renderFlow({ initialPeople: [person(), person({ name: "Ama Mensah" })] });
    fireEvent.click(screen.getByRole("button", { name: "Continue with 2 people" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "Check and send" })).toBeTruthy();

    const send = screen.getByRole("button", { name: "Send 19.45 USDC" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(api.confirm).toHaveBeenCalledWith("pcus_1", "acc_usdc", "tok_1"));
    expect(await screen.findByText("of 2 paid")).toBeTruthy();
    // The draft is cleared once sent.
    expect(loadDraft("biz_1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Follow every payout" }));
    expect(onFollow).toHaveBeenCalledWith(expect.objectContaining({ id: "77" }), STELLAR);
  });

  it("never shows 0 when Mboka can't price the total", async () => {
    api.preview.mockResolvedValue({ ...PREVIEW, totals: { ...PREVIEW.totals, totalDebit: "0", totalFee: "0", complete: false, covered: null } });
    renderFlow({ initialPeople: [person()] });
    fireEvent.click(screen.getByRole("button", { name: "Continue with 1 person" }));
    expect(await screen.findByText(/can’t estimate the total/)).toBeTruthy();
    expect(screen.queryByText(/^0(\.00)?$/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("button", { name: "Send to 2 people" })).toBeTruthy();
  });

  it("formats the amount on the send button", async () => {
    api.preview.mockResolvedValue({ ...PREVIEW, totals: { ...PREVIEW.totals, totalDebit: "10510.45", currency: "KES" } });
    renderFlow({ initialPeople: [person()] });
    fireEvent.click(screen.getByRole("button", { name: "Continue with 1 person" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(screen.getByRole("button", { name: "Send 10,510.45 KES" })).toBeTruthy();
  });

  it("says who failed when sending finishes with failures", async () => {
    api.preview.mockResolvedValue(PREVIEW);
    const settled = {
      ...RUN,
      status: "partially_failed",
      counts: { pending: 0, processing: 0, completed: 1, failed: 1 },
      items: [RUN.items[0], { ...RUN.items[1], status: "failed" }],
    };
    api.confirm.mockResolvedValue(settled);
    api.get.mockResolvedValue(settled);
    renderFlow({ initialPeople: [person()] });
    fireEvent.click(screen.getByRole("button", { name: "Continue with 1 person" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Send 19.45 USDC" }));
    expect(await screen.findByRole("heading", { name: "1 of 2 paid · 1 failed" })).toBeTruthy();
    expect(screen.getByText(/send again to the people who failed/)).toBeTruthy();
  });

  it("keeps unsent people as a draft for this business", async () => {
    renderFlow({ initialPeople: [person()] });
    await waitFor(() => expect(loadDraft("biz_1")?.people).toHaveLength(1));
    expect(loadDraft("other_biz")).toBeNull();
  });

  it("shows a safe-retry message when sending fails", async () => {
    api.preview.mockResolvedValue(PREVIEW);
    api.confirm.mockRejectedValue(new Error("Network error."));
    renderFlow({ initialPeople: [person()] });
    fireEvent.click(screen.getByRole("button", { name: "Continue with 1 person" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Send 19.45 USDC" }));
    const alert = await screen.findByText(/won’t be sent twice/);
    expect(within(alert).getByText(/Network error/)).toBeTruthy();
  });
});

describe("pctClass", () => {
  it("snaps to literal width classes", () => {
    expect(pctClass(0)).toBe("w-0");
    expect(pctClass(49)).toBe("w-1/2");
    expect(pctClass(100)).toBe("w-full");
    expect(pctClass(140)).toBe("w-full");
    expect(pctClass(-3)).toBe("w-0");
  });
});
