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
  amount_mode: "fixed",
  allow_cross_currency: false,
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

const KES: LinkAccount = { entityId: "pcus_1", accountId: "acct_kes", currency: "KES", label: "KES account" };

/** Open the create dialog on an empty list and pick the receiving account. */
async function startCreate(account: RegExp = /EUR account/) {
  fireEvent.click(await screen.findByRole("button", { name: "Create your first link" }));
  const dialog = await screen.findByRole("dialog", { name: "Where should the money go?" });
  fireEvent.click(within(dialog).getByRole("button", { name: account }));
  return screen.findByRole("dialog", { name: "What is it for?" });
}

const fill = (dialog: HTMLElement, label: string | RegExp, value: string) =>
  fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });

const proceed = () => fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Continue" }));

describe("PaymentLinksScreen", () => {
  it("asks for a receiving account before anything else", () => {
    renderScreen([]);
    expect(screen.getByText("No account can receive payments yet")).toBeInTheDocument();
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
    expect(screen.queryByText("Open an account that can receive payments first")).toBeNull();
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
    expect(screen.queryByText("Open an account that can receive payments first")).toBeNull();
  });

  it("shows an error state, not an empty list, when links can't load", async () => {
    api.list.mockRejectedValue(new Error("Couldn’t load payment links. Try again."));
    renderScreen();
    expect(await screen.findByText("We couldn’t load your payment links")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("lists links with amount and status, and filters them", async () => {
    api.list.mockResolvedValue([LINK, { ...LINK, id: "pl_zzzzzzzzzzzzzzzzzzzzzzzz", title: "Deposit", status: "paused" }]);
    renderScreen();
    expect(await screen.findByText("Invoice INV-0042")).toBeInTheDocument();
    expect(screen.getAllByText("Active").length).toBeGreaterThan(1);
    expect(screen.getAllByText("Not paid yet")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "New link" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Payment links" })).toBeNull();
    expect(api.list).toHaveBeenCalledWith("pcus_1");

    fireEvent.click(screen.getByRole("button", { name: "Paused" }));
    expect(screen.queryByText("Invoice INV-0042")).toBeNull();
    expect(screen.getByText("Deposit")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Paused" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Expired" }));
    expect(screen.getByText("No expired links")).toBeInTheDocument();
  });

  it("never shows 0.00 for a link whose customer chooses the amount", async () => {
    api.list.mockResolvedValue([{ ...LINK, amount: "0.00", amount_mode: "open" }]);
    renderScreen();
    expect(await screen.findByText("Customer chooses")).toBeInTheDocument();
    expect(screen.queryByText("0.00")).toBeNull();
  });

  it("creates a link in four steps and shows it to share", async () => {
    api.list.mockResolvedValue([]);
    api.create.mockResolvedValue({ ...LINK, methods: ["open_banking"] });
    renderScreen([EUR, CAD]);
    let dialog = await startCreate();

    proceed();
    expect(await within(dialog).findByText("Give the link a name of at least 2 characters.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "How can customers pay?" })).toBeNull();

    fill(dialog, "Title", "Invoice INV-0042");
    fill(dialog, "Amount in EUR", "1,250.5");
    fireEvent.click(within(dialog).getByRole("radio", { name: /Many payments/ }));
    proceed();

    dialog = await screen.findByRole("dialog", { name: "How can customers pay?" });
    const bank = within(dialog).getByRole("switch", { name: /Pay by bank/ });
    const transfer = within(dialog).getByRole("switch", { name: /^Bank transfer/ });
    expect(bank).toHaveAttribute("aria-checked", "true");
    fireEvent.click(transfer);
    expect(transfer).toHaveAttribute("aria-checked", "false");
    // The last way to pay can't be turned off, and the row says why.
    fireEvent.click(bank);
    expect(bank).toHaveAttribute("aria-checked", "true");
    expect(within(dialog).getByText("Keep at least one way to pay on")).toBeInTheDocument();
    proceed();

    dialog = await screen.findByRole("dialog", { name: "Check your link" });
    expect(within(dialog).getByText("From Europe · EUR")).toBeInTheDocument();
    expect(within(dialog).getByText("Many payments")).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));

    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith("pcus_1", {
        account_id: "acct_eur",
        title: "Invoice INV-0042",
        amount: "1250.50",
        amount_mode: "fixed",
        kind: "reusable",
        description: null,
        methods: ["open_banking"],
        min_amount: null,
        max_amount: null,
        expires_at: null,
        allow_cross_currency: false,
      }),
    );
    dialog = await screen.findByRole("dialog", { name: "Link ready" });
    expect(within(dialog).getByText(LINK.url)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", expect.stringContaining("https://wa.me/?text="));
    expect(within(dialog).getByText("Bank details and wallet addresses never appear in the preview.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "QR code" }));
    expect(within(dialog).getByRole("button", { name: "QR code" })).toHaveAttribute("aria-expanded", "true");
  });

  it("lets customers pay in another held currency with only the methods left on", async () => {
    api.list.mockResolvedValue([]);
    api.create.mockResolvedValue({ ...LINK, currency: "CAD" });
    renderScreen([CAD, KES]);
    let dialog = await startCreate(/CAD account/);
    fill(dialog, "Title", "Workshop seat");
    fill(dialog, "Amount in CAD", "140");
    proceed();

    dialog = await screen.findByRole("dialog", { name: "How can customers pay?" });
    expect(within(dialog).queryByRole("switch", { name: /M-Pesa in KES/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole("switch", { name: /Pay in KES/ }));
    fireEvent.click(within(dialog).getByRole("switch", { name: /Mobile money in KES/ }));
    fireEvent.click(within(dialog).getByRole("switch", { name: /Bank transfer in KES/ }));
    expect(within(dialog).getByText("1 of 3 ways to pay on")).toBeInTheDocument();
    proceed();

    dialog = await screen.findByRole("dialog", { name: "Check your link" });
    expect(within(dialog).getByText("From Kenya · KES")).toBeInTheDocument();
    expect(within(dialog).getByText(/see a locked rate/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    await waitFor(() =>
      expect(api.create.mock.calls[0]![1]).toMatchObject({
        methods: ["interac", "bank_transfer"],
        allow_cross_currency: true,
        pay_methods: { KES: ["mpesa"] },
      }),
    );
  });

  it("offers mobile money from other African countries on a USDT Polygon account", async () => {
    const USDT: LinkAccount = { entityId: "pcus_1", accountId: "acct_usdt", currency: "USDT", label: "USDT · Polygon", network: "Polygon" };
    api.list.mockResolvedValue([]);
    api.create.mockResolvedValue({ ...LINK, currency: "USDT", methods: ["bank_transfer", "momo_collect"] });
    renderScreen([USDT]);
    let dialog = await startCreate(/USDT · Polygon/);
    fill(dialog, "Title", "Design sprint");
    fill(dialog, "Amount in USDT", "500");
    proceed();
    dialog = await screen.findByRole("dialog", { name: "How can customers pay?" });
    expect(within(dialog).getByRole("switch", { name: /Mobile money/ })).toHaveAttribute("aria-checked", "true");
    expect(within(dialog).getByText("Customers in 15 African countries pay in their own currency")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("switch", { name: /pay from their bank/ }));
    proceed();
    dialog = await screen.findByRole("dialog", { name: "Check your link" });
    expect(within(dialog).getByText("From 15 African countries")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    await waitFor(() => expect(api.create.mock.calls[0]![1]).toMatchObject({ methods: ["bank_transfer", "momo_collect"] }));
  });

  it("doesn't offer that rail on a USDT account on another chain", async () => {
    const USDT: LinkAccount = { entityId: "pcus_1", accountId: "acct_usdt", currency: "USDT", label: "USDT · Base", network: "Base" };
    api.list.mockResolvedValue([]);
    renderScreen([USDT]);
    const dialog = await startCreate(/USDT · Base/);
    fill(dialog, "Title", "Design sprint");
    fill(dialog, "Amount in USDT", "500");
    proceed();
    const step = await screen.findByRole("dialog", { name: "How can customers pay?" });
    expect(within(step).queryByRole("switch", { name: /Mobile money/ })).toBeNull();
  });

  it("creates a customer-chooses link with a range, a note and an expiry", async () => {
    api.list.mockResolvedValue([]);
    api.create.mockResolvedValue({ ...LINK, amount: "0.00", amount_mode: "open" });
    renderScreen();
    let dialog = await startCreate();
    fill(dialog, "Title", "Catering deposit");
    fireEvent.click(within(dialog).getByRole("radio", { name: /Customer chooses/ }));
    fill(dialog, /Lowest/, "500");
    fill(dialog, /Highest/, "100");
    proceed();
    expect(await within(dialog).findByText("The lowest amount can’t be more than the highest.")).toBeInTheDocument();
    fill(dialog, /Highest/, "1500");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add a note or expiry" }));
    fill(dialog, /Note/, "Due on receipt");
    fireEvent.click(within(dialog).getByRole("radio", { name: "In 7 days" }));
    proceed();
    await screen.findByRole("dialog", { name: "How can customers pay?" });
    proceed();
    dialog = await screen.findByRole("dialog", { name: "Check your link" });
    expect(within(dialog).getByText(/They choose the amount/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    await waitFor(() =>
      expect(api.create.mock.calls[0]![1]).toMatchObject({
        amount: null,
        amount_mode: "open",
        min_amount: "500.00",
        max_amount: "1500.00",
        description: "Due on receipt",
        expires_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      }),
    );
  });

  it("shows accounts that aren't ready, disabled, with the reason", async () => {
    api.list.mockResolvedValue([]);
    const opening: LinkAccount = { ...CAD, accountId: "acct_gbp", currency: "GBP", label: "GBP account", eligible: false, reason: "This GBP account isn’t ready to receive yet" };
    renderScreen([{ ...EUR, eligible: true, reason: null }, opening]);
    fireEvent.click(await screen.findByRole("button", { name: "Create your first link" }));
    const dialog = await screen.findByRole("dialog");
    const row = within(dialog).getByRole("button", { name: /GBP account/ });
    expect(row).toBeDisabled();
    expect(within(row).getByText("This GBP account isn’t ready to receive yet")).toBeInTheDocument();
    expect(within(row).getByText("Not ready")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /EUR account/ })).toBeEnabled();
    expect(within(dialog).getAllByTestId(/account-mark-/).length).toBeGreaterThanOrEqual(2);
  });

  it("enforces the account currency's limits", async () => {
    api.list.mockResolvedValue([]);
    renderScreen([CAD]);
    const dialog = await startCreate(/CAD account/);
    fill(dialog, "Title", "Rent");
    fill(dialog, "Amount in CAD", "30000");
    proceed();
    expect(await within(dialog).findByText("The most a CAD link can ask for is 25,000.00.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "How can customers pay?" })).toBeNull();
  });

  it("shows the server's message beside Create link when creating fails (H-12)", async () => {
    api.list.mockResolvedValue([]);
    api.create.mockRejectedValue(new Error("This account can't take payments right now."));
    renderScreen();
    let dialog = await startCreate();
    fill(dialog, "Title", "Rent");
    fill(dialog, "Amount in EUR", "100");
    proceed();
    await screen.findByRole("dialog", { name: "How can customers pay?" });
    proceed();
    dialog = await screen.findByRole("dialog", { name: "Check your link" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create link" }));
    const message = await within(dialog).findByText("This account can't take payments right now.");
    const footer = message.closest("footer");
    expect(footer).not.toBeNull();
    expect(within(footer as HTMLElement).getByRole("button", { name: "Create link" })).toBeInTheDocument();
  });

  it("lets the merchant go back and edit from the review", async () => {
    api.list.mockResolvedValue([]);
    renderScreen();
    let dialog = await startCreate();
    fill(dialog, "Title", "Rent");
    fill(dialog, "Amount in EUR", "100");
    proceed();
    await screen.findByRole("dialog", { name: "How can customers pay?" });
    proceed();
    dialog = await screen.findByRole("dialog", { name: "Check your link" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit payments" }));
    dialog = await screen.findByRole("dialog", { name: "What is it for?" });
    expect(within(dialog).getByLabelText("Title")).toHaveValue("Rent");
  });

  it("only offers accounts from the entity whose links it lists", async () => {
    api.list.mockResolvedValue([]);
    renderScreen([EUR, GBP_OTHER]);
    fireEvent.click(await screen.findByRole("button", { name: "Create your first link" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /EUR account/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /GBP account/ })).toBeNull();
    expect(api.list).toHaveBeenCalledWith("pcus_1");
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

  it("shows how to share an active link and what it accepts", async () => {
    api.list.mockResolvedValue([LINK]);
    api.get.mockResolvedValue({ ...LINK, allow_cross_currency: true, pay_methods: { KES: ["mpesa"] }, payments: [] });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Invoice INV-0042/ }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("From Kenya · KES")).toBeInTheDocument();
    expect(within(dialog).getByText("M-Pesa")).toBeInTheDocument();
    expect(within(dialog).getByText(/into EUR account/)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "WhatsApp" })).toBeInTheDocument();
    expect(within(dialog).getByText("No payments yet")).toBeInTheDocument();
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
