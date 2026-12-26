// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkAccount, PaymentLink, PaymentLinkDetail } from "@/lib/services/paymentLinks";
import PaymentLinksScreen from "./PaymentLinksScreen";

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), setStatus: vi.fn() }));
vi.mock("@/lib/services/paymentLinks", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/paymentLinks")>();
  return { ...real, paymentLinksApi: api };
});

const EUR: LinkAccount = { entityId: "pcus_1", accountId: "acct_eur", currency: "EUR", label: "EUR account" };
const CAD: LinkAccount = { entityId: "pcus_1", accountId: "acct_cad", currency: "CAD", label: "CAD account" };
const GBP_OTHER: LinkAccount = { entityId: "pcus_2", accountId: "acct_gbp", currency: "GBP", label: "GBP account" };

const LINK: PaymentLink = {
  id: "pl_abcdefghijklmnopqrstuvwx",
  url: "https://app.mboka.co/pay/pl_abcdefghijklmnopqrstuvwx",
  title: "Invoice INV-0042",
  description: null,
  amount: "250.00",
  currency: "EUR",
  kind: "one_time",
  status: "active",
  methods: ["open_banking"],
  account_id: "acct_eur",
  paid_count: 0,
  paid_total: "0.00",
  created_at: "2026-12-20T10:00:00Z",
};

function renderScreen(accounts: LinkAccount[] = [EUR]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PaymentLinksScreen accounts={accounts} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PaymentLinksScreen", () => {
  it("asks for a CAD, EUR or GBP account before anything else", () => {
    renderScreen([]);
    expect(screen.getByText("Open a CAD, EUR or GBP account first")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New link" })).toBeNull();
    expect(api.list).not.toHaveBeenCalled();
  });

  it("shows an error, not 'open an account', when accounts can't load", () => {
    const retry = vi.fn();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <PaymentLinksScreen accounts={[]} accountsStatus="error" onRetryAccounts={retry} />
      </QueryClientProvider>,
    );
    expect(screen.getByText("We couldn’t load your accounts")).toBeInTheDocument();
    expect(screen.queryByText("Open a CAD, EUR or GBP account first")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
  });

  it("waits for accounts before deciding there are none", () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <PaymentLinksScreen accounts={[]} accountsStatus="loading" />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText("Loading payment links")).toBeInTheDocument();
    expect(screen.queryByText("Open a CAD, EUR or GBP account first")).toBeNull();
  });

  it("shows an error state, not an empty list, when links can't load", async () => {
    api.list.mockRejectedValue(new Error("Couldn’t load payment links. Try again."));
    renderScreen();
    expect(await screen.findByText("We couldn’t load your payment links")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("lists links with amount and status", async () => {
    api.list.mockResolvedValue([LINK, { ...LINK, id: "pl_zzzzzzzzzzzzzzzzzzzzzzzz", title: "Deposit", status: "paused" }]);
    renderScreen();
    expect(await screen.findByText("Invoice INV-0042")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Paused")).toBeInTheDocument();
    expect(screen.getAllByText("Not paid yet")).toHaveLength(2);
    expect(api.list).toHaveBeenCalledWith("pcus_1");
  });

  it("creates a link into the chosen account and shows it to copy", async () => {
    api.list.mockResolvedValue([]);
    api.create.mockResolvedValue({ ...LINK, currency: "CAD", methods: ["interac"] });
    renderScreen([EUR, CAD]);
    fireEvent.click(await screen.findByRole("button", { name: "Create your first link" }));

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    expect(await within(dialog).findByText("Give the link a name of at least 2 characters.")).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("What it’s for"), { target: { value: "Invoice INV-0042" } });
    fireEvent.change(within(dialog).getByLabelText("Amount (EUR)"), { target: { value: "1,250.5" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Many payments/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));

    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith("pcus_1", {
        account_id: "acct_eur",
        title: "Invoice INV-0042",
        amount: "1250.50",
        kind: "reusable",
        description: null,
      }),
    );
    expect(await screen.findByText("Your link is ready")).toBeInTheDocument();
    expect(screen.getByText(LINK.url)).toBeInTheDocument();
  });

  it("says which accounts can take payment links", async () => {
    api.list.mockResolvedValue([]);
    renderScreen([CAD]);
    fireEvent.click(await screen.findByRole("button", { name: "New link" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/only be paid into CAD, EUR or GBP accounts/)).toBeInTheDocument();
  });

  it("lists every account in the picker with a logo, and only eligible ones can be chosen", async () => {
    api.list.mockResolvedValue([]);
    const USD: LinkAccount = {
      entityId: "pcus_1",
      accountId: "acct_usd",
      currency: "USD",
      label: "Payroll · USD",
      eligible: false,
      reason: "Payment links take CAD, EUR or GBP",
    };
    const USDC: LinkAccount = {
      entityId: "pcus_1",
      accountId: "acct_usdc",
      currency: "USDC",
      label: "USDC · Stellar",
      eligible: false,
      reason: "Payment links take CAD, EUR or GBP",
      network: "stellar",
    };
    renderScreen([
      { ...CAD, eligible: true, reason: null },
      { ...EUR, eligible: true, reason: null },
      USD,
      USDC,
    ]);
    fireEvent.click(await screen.findByRole("button", { name: "New link" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Paid into/ }));
    const list = await screen.findByRole("listbox");
    expect(within(list).getByRole("option", { name: /CAD account/ })).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: /EUR account/ })).toBeInTheDocument();
    const usd = within(list).getByRole("option", { name: /Payroll · USD/ });
    expect(usd).toHaveAttribute("aria-disabled", "true");
    expect(within(usd).getByText("Payment links take CAD, EUR or GBP")).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: /USDC · Stellar/ })).toHaveAttribute("aria-disabled", "true");
    expect(within(list).getAllByTestId(/account-mark-/).length).toBeGreaterThanOrEqual(4);
  });

  it("enforces the account currency's limits", async () => {
    api.list.mockResolvedValue([]);
    renderScreen([CAD]);
    fireEvent.click(await screen.findByRole("button", { name: "New link" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("What it’s for"), { target: { value: "Rent" } });
    fireEvent.change(within(dialog).getByLabelText("Amount (CAD)"), { target: { value: "30000" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    expect(await within(dialog).findByText("The most a CAD link can ask for is 25,000.00.")).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("surfaces the server's message when creating fails", async () => {
    api.list.mockResolvedValue([]);
    api.create.mockRejectedValue(new Error("This account can't take payments right now."));
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "New link" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("What it’s for"), { target: { value: "Rent" } });
    fireEvent.change(within(dialog).getByLabelText("Amount (EUR)"), { target: { value: "100" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    expect(await within(dialog).findByText("This account can't take payments right now.")).toBeInTheDocument();
  });

  it("shows the create error beside Create link, not under the form (H-12)", async () => {
    api.list.mockResolvedValue([]);
    api.create.mockRejectedValue(new Error("Request failed (404)"));
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "New link" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("What it’s for"), { target: { value: "Rent" } });
    fireEvent.change(within(dialog).getByLabelText("Amount (EUR)"), { target: { value: "100" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    const message = await within(dialog).findByText("Request failed (404)");
    const footer = message.closest("footer");
    expect(footer).not.toBeNull();
    expect(within(footer as HTMLElement).getByRole("button", { name: "Create link" })).toBeInTheDocument();
    expect(message.closest("form")).toBeNull();
  });

  it("opens a link's payments and pauses it", async () => {
    const detail: PaymentLinkDetail = {
      ...LINK,
      paid_count: 1,
      paid_total: "250.00",
      payments: [
        { id: "plp_aaaaaaaaaaaaaaaaaaaaaaaa", method: "open_banking", status: "paid", amount: "250.00", currency: "EUR", payer_name: "Jane Doe", payer_email: null, created_at: null },
      ],
    };
    api.list.mockResolvedValue([LINK]);
    api.get.mockResolvedValue(detail);
    api.setStatus.mockResolvedValue({ ...LINK, status: "paused" });
    renderScreen();

    fireEvent.click(await screen.findByRole("button", { name: /Invoice INV-0042/ }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("Jane Doe")).toBeInTheDocument();
    expect(within(dialog).getByText("Payments · 1 paid")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Pause link" }));
    await waitFor(() => expect(api.setStatus).toHaveBeenCalledWith("pcus_1", LINK.id, "paused"));
  });

  it("only offers accounts from the entity whose links it lists", async () => {
    api.list.mockResolvedValue([]);
    renderScreen([EUR, GBP_OTHER]);
    fireEvent.click(await screen.findByRole("button", { name: "New link" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /Paid into: EUR account/ })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /Paid into/ }));
    const list = await screen.findByRole("listbox");
    expect(within(list).getByRole("option", { name: /EUR account/ })).toBeInTheDocument();
    expect(within(list).queryByRole("option", { name: /GBP account/ })).toBeNull();
    expect(api.list).toHaveBeenCalledWith("pcus_1");
  });

  it("doesn't carry one link's pause error into another link", async () => {
    const other = { ...LINK, id: "pl_zzzzzzzzzzzzzzzzzzzzzzzz", title: "Deposit" };
    api.list.mockResolvedValue([LINK, other]);
    api.get.mockImplementation(async (_e: string, id: string) => ({ ...(id === LINK.id ? LINK : other), payments: [] }));
    api.setStatus.mockRejectedValue(new Error("Couldn’t pause this link."));
    renderScreen();

    fireEvent.click(await screen.findByRole("button", { name: /Invoice INV-0042/ }));
    let dialog = await screen.findByRole("dialog");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Pause link" }));
    expect(await within(dialog).findByText("Couldn’t pause this link.")).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: /Deposit/ }));
    dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("button", { name: "Pause link" });
    expect(within(dialog).queryByText("Couldn’t pause this link.")).toBeNull();
  });

  it("shows an unknown payment amount as a dash through Amount", async () => {
    api.list.mockResolvedValue([LINK]);
    api.get.mockResolvedValue({
      ...LINK,
      payments: [{ id: "plp_bbbbbbbbbbbbbbbbbbbbbbbb", method: "interac", status: "pending", amount: null, currency: null, payer_name: null, payer_email: null, created_at: null }],
    });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Invoice INV-0042/ }));
    const dialog = await screen.findByRole("dialog");
    const row = (await within(dialog).findByText("Customer")).closest("li")!;
    expect(row.querySelector('[data-slot="amount"]')).toHaveTextContent("—");
  });
});
