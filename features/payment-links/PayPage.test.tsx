// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PayOption, PublicLink, PublicPayment } from "@/lib/services/paymentLinks";
import PayPage from "./PayPage";

const api = vi.hoisted(() => ({ link: vi.fn(), start: vi.fn(), status: vi.fn(), quote: vi.fn() }));
vi.mock("@/lib/services/paymentLinks", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/paymentLinks")>();
  return { ...real, publicPayApi: { ...real.publicPayApi, ...api } };
});

const LINK_ID = "pl_abcdefghijklmnopqrstuvwx";
const PAY_ID = "plp_aaaaaaaaaaaaaaaaaaaaaaaa";

const opt = (countryCode: string | null, currency: string, methods: string[]): PayOption => ({ countryCode, currency, methods });

const EUR_LINK: PublicLink = {
  id: LINK_ID,
  businessName: "Acme Trading",
  title: "Invoice INV-0042",
  description: "Thanks for your order",
  amount: "250.00",
  currency: "EUR",
  status: "active",
  methods: ["open_banking"],
  amountMode: "fixed",
  minAmount: null,
  maxAmount: null,
  expiresAt: null,
  allowCrossCurrency: false,
  payCurrencies: [],
  payOptions: [opt("DE", "EUR", ["open_banking"]), opt("FR", "EUR", ["open_banking"])],
};
const CAD_LINK: PublicLink = {
  ...EUR_LINK,
  title: "Workshop seat",
  description: null,
  amount: "140.00",
  currency: "CAD",
  methods: ["interac", "bank_transfer"],
  payOptions: [opt("CA", "CAD", ["interac", "bank_transfer"])],
};
const CAD_KES_LINK: PublicLink = {
  ...CAD_LINK,
  allowCrossCurrency: true,
  payCurrencies: ["KES"],
  payOptions: [opt("CA", "CAD", ["interac", "bank_transfer"]), opt("KE", "KES", ["mpesa"])],
};
const KES_LINK: PublicLink = {
  ...EUR_LINK,
  title: "Catering deposit",
  description: null,
  amount: "2500.00",
  currency: "KES",
  methods: ["mpesa"],
  payOptions: [opt("KE", "KES", ["mpesa"])],
};

const payment = (over: Partial<PublicPayment>): PublicPayment => ({
  id: PAY_ID,
  method: "interac",
  status: "pending",
  next: "none",
  instructions: null,
  failureReason: null,
  ...over,
});

const QUOTE = {
  quote_id: "plq_bbbbbbbbbbbbbbbbbbbbbbbb",
  pay_amount: "13420.40",
  pay_currency: "KES",
  receive_amount: "140.00",
  receive_currency: "CAD",
  rate: "95.86",
  expires_at: new Date(Date.now() + 4 * 60_000).toISOString(),
};

function renderPage(props: Partial<Parameters<typeof PayPage>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PayPage linkId={LINK_ID} {...props} />
    </QueryClientProvider>,
  );
}

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", `/pay/${LINK_ID}`);
});

describe("PayPage — what the payer sees first", () => {
  it("shows who is asking, for what, how much and where they are paying from", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    renderPage();
    expect(await screen.findByRole("heading", { name: "Invoice INV-0042" })).toBeInTheDocument();
    expect(screen.getAllByText("Acme Trading").length).toBeGreaterThan(0);
    expect(screen.getByText("Thanks for your order")).toBeInTheDocument();
    const summary = screen.getByRole("region", { name: "Payment summary" });
    expect(within(summary).getByText("250.00")).toBeInTheDocument();
    expect(within(summary).getByText("Paying from")).toBeInTheDocument();
    expect(within(summary).getByText("Germany")).toBeInTheDocument();
    expect(screen.getByText("Pay by bank")).toBeInTheDocument();
  });

  it("puts what happens next and the amount on the one pay button", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    expect(await screen.findByRole("button", { name: "Send Interac request · 140.00 CAD" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Bank transfer/ }));
    expect(screen.getByRole("button", { name: "Get bank details · 140.00 CAD" })).toBeInTheDocument();
  });

  it("moves between ways to pay with the arrow keys, like native radios", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    const interac = await screen.findByRole("radio", { name: /Interac e-Transfer/ });
    const transfer = screen.getByRole("radio", { name: /Bank transfer/ });
    expect(interac).toHaveAttribute("tabindex", "0");
    expect(transfer).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(interac, { key: "ArrowDown" });
    expect(transfer).toHaveAttribute("aria-checked", "true");
    expect(transfer).toHaveFocus();
    fireEvent.keyDown(transfer, { key: "ArrowDown" });
    expect(interac).toHaveAttribute("aria-checked", "true");
  });

  it("links the Mboka logo and credits ElementPay", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    await screen.findByRole("heading", { name: "Workshop seat" });
    expect(screen.getByRole("link", { name: /Mboka/ })).toHaveAttribute("href", "https://www.mboka.finance");
    const powered = screen.getByRole("link", { name: "Powered by ElementPay" });
    expect(powered).toHaveAttribute("href", "https://www.elementpay.net");
    expect(powered).toHaveAttribute("target", "_blank");
  });

  it("fails closed when the link can't be loaded", async () => {
    api.link.mockRejectedValue(new Error("This payment link doesn't exist."));
    renderPage();
    expect(await screen.findByText("This payment link isn’t available")).toBeInTheDocument();
    expect(screen.getByText("This payment link doesn't exist.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).toBeNull();
  });

  it.each([
    ["paused", "This link isn’t taking payments right now"],
    ["paid", "This link has already been paid"],
    ["expired", "This link has expired"],
  ] as const)("takes no payment on a %s link", async (status, title) => {
    api.link.mockResolvedValue({ ...EUR_LINK, status });
    renderPage();
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).toBeNull();
  });
});

describe("PayPage — paying from a country", () => {
  it("starts on the payer's own country when the link takes it", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    api.quote.mockResolvedValue(QUOTE);
    renderPage({ detectedCountry: "KE" });
    const summary = await screen.findByRole("region", { name: "Payment summary" });
    expect(within(summary).getByText("Kenya")).toBeInTheDocument();
    expect(screen.getByText("M-Pesa")).toBeInTheDocument();
    expect(screen.queryByText("Interac e-Transfer")).toBeNull();
    expect(await within(summary).findByText("13,420.40")).toBeInTheDocument();
    expect(within(summary).getByText(/receives/)).toBeInTheDocument();
    expect(api.quote).toHaveBeenCalledWith(LINK_ID, { pay_currency: "KES", method: "mpesa" });
  });

  it("asks for the country first when it can't tell and the currencies differ", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    renderPage({ detectedCountry: "BR" });
    expect(await screen.findByRole("heading", { name: "Where are you paying from?" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).toBeNull();
    expect(screen.queryByRole("button", { name: /Send/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Canada/ }));
    expect(await screen.findByLabelText("Your name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send Interac request · 140.00 CAD" })).toBeInTheDocument();
  });

  it("lets the payer change country, and the methods follow", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    api.quote.mockResolvedValue(QUOTE);
    renderPage({ detectedCountry: "CA" });
    fireEvent.click(await screen.findByRole("button", { name: /Paying from/ }));
    const sheet = await screen.findByRole("dialog", { name: "Where are you paying from?" });
    fireEvent.click(within(sheet).getByRole("button", { name: /Kenya/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByLabelText("M-Pesa number")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Send M-Pesa prompt · 13,420.40 KES" })).toBeInTheDocument();
  });

  it("shows the country without a way to change it on a one-country link", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    const summary = await screen.findByRole("region", { name: "Payment summary" });
    expect(within(summary).getByText("Canada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Paying from/ })).toBeNull();
  });

  it("blocks paying on a rate that ran out until the payer gets a new one", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    api.quote.mockResolvedValue({ ...QUOTE, expires_at: new Date(Date.now() - 1000).toISOString() });
    renderPage({ detectedCountry: "KE" });
    expect(await screen.findByText("Rate expired")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Send M-Pesa prompt/ })).toBeDisabled();
    api.quote.mockResolvedValue(QUOTE);
    fireEvent.click(screen.getByRole("button", { name: "Get a new rate" }));
    await waitFor(() => expect(screen.queryByText("Rate expired")).toBeNull());
    expect(screen.getByRole("button", { name: /Send M-Pesa prompt/ })).toBeEnabled();
  });
});

describe("PayPage — only the fields a method needs", () => {
  it("asks mobile money payers for a name and a phone, never an email", async () => {
    api.link.mockResolvedValue(KES_LINK);
    api.start.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    api.status.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    renderPage();
    await screen.findByLabelText("Your name");
    expect(screen.queryByLabelText(/Email/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Send M-Pesa prompt/ }));
    expect(await screen.findByText("Enter the phone number that will pay.")).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();

    type("Your name", " Amina Yusuf ");
    type("M-Pesa number", "0712 345 678");
    fireEvent.click(screen.getByRole("button", { name: /Send M-Pesa prompt/ }));
    await waitFor(() =>
      expect(api.start).toHaveBeenCalledWith(LINK_ID, { method: "mpesa", payer: { name: "Amina Yusuf", phone: "0712 345 678" } }),
    );
    expect(await screen.findByText("Check your phone")).toBeInTheDocument();
    expect(screen.getByText("0712 345 678")).toBeInTheDocument();
  });

  it("asks Interac payers for the email the request goes to", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    api.start.mockResolvedValue(payment({ next: "interac_email" }));
    api.status.mockResolvedValue(payment({ next: "interac_email" }));
    renderPage();
    await screen.findByLabelText("Your name");
    type("Your name", "Jane Doe");
    fireEvent.click(screen.getByRole("button", { name: /Send Interac request/ }));
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    type("Email for the Interac request", "jane@example.com");
    fireEvent.click(screen.getByRole("button", { name: /Send Interac request/ }));
    await waitFor(() =>
      expect(api.start).toHaveBeenCalledWith(LINK_ID, { method: "interac", payer: { name: "Jane Doe", email: "jane@example.com" } }),
    );
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
    expect(window.location.search).toBe(`?payment=${PAY_ID}`);
  });

  it("sends the payer's bank country with a EUR bank payment and hands off to the bank", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    api.start.mockResolvedValue(payment({ method: "open_banking", next: "checkout" }));
    const navigate = vi.fn();
    renderPage({ navigate, detectedCountry: "FR" });
    await screen.findByLabelText("Your name");
    type("Your name", "Jane Doe");
    type("Email for your receipt", "jane@example.com");
    fireEvent.click(screen.getByRole("button", { name: /Continue to your bank/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/api/pay/${LINK_ID}/payments/${PAY_ID}/checkout`));
    expect(api.start.mock.calls[0]![1]).toMatchObject({ method: "open_banking", country_code: "FR" });
  });

  it("takes the payer's amount on a customer-chooses link", async () => {
    api.link.mockResolvedValue({ ...KES_LINK, amountMode: "open", amount: "0.00", minAmount: "500.00", maxAmount: "150000.00" });
    api.start.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    api.status.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    renderPage();
    await screen.findByLabelText("Amount");
    expect(screen.queryByText("0.00")).toBeNull();
    type("Your name", "Amina Yusuf");
    type("M-Pesa number", "0712345678");
    fireEvent.click(screen.getByRole("button", { name: "Send M-Pesa prompt" }));
    expect(await screen.findByText("Enter an amount like 25.00.")).toBeInTheDocument();
    type("Amount", "2,500");
    fireEvent.click(screen.getByRole("button", { name: "Send M-Pesa prompt · 2,500.00 KES" }));
    await waitFor(() => expect(api.start.mock.calls[0]![1]).toMatchObject({ amount: "2500.00" }));
  });
});

describe("PayPage — after the payer starts", () => {
  it("confirms a payment that landed", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    api.status.mockResolvedValue(payment({ status: "paid" }));
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("Payment received")).toBeInTheDocument();
    expect(screen.getByText("Interac e-Transfer")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).toBeNull();
  });

  it.each([
    ["mpesa", "wrong_pin", "The PIN wasn’t accepted", "Send the prompt again"],
    ["mpesa", "insufficient_funds", "Not enough M-Pesa balance", "Try again"],
    ["mpesa", "cancelled", "You cancelled the prompt", "Send the prompt again"],
    ["interac", "declined", "The request was declined", "Send a new request"],
    ["open_banking", "cancelled", "You cancelled at your bank", "Try again"],
    ["open_banking", null, "Payment didn’t go through", "Try again"],
  ] as const)("says why a %s payment failed (%s) and offers one way forward", async (method, failureReason, title, cta) => {
    api.link.mockResolvedValue(CAD_LINK);
    api.status.mockResolvedValue(payment({ method, status: "failed", failureReason }));
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/haven’t been charged|Nothing was taken/);
    fireEvent.click(screen.getByRole("button", { name: cta }));
    expect(await screen.findByLabelText("Your name")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("shows transfer details with a copy button for each", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    api.status.mockResolvedValue(
      payment({
        method: "bank_transfer",
        next: "instructions",
        instructions: {
          reference: "MBK7QK2X9P4A",
          amount: "140.00",
          currency: "CAD",
          fields: [
            { label: "Amount", value: "140.00 CAD" },
            { label: "Reference", value: "MBK7QK2X9P4A" },
          ],
        },
      }),
    );
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("Send a bank transfer")).toBeInTheDocument();
    expect(screen.getByText("MBK7QK2X9P4A")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(2);
    expect(screen.getByText("Without the reference we may not be able to match your transfer.")).toBeInTheDocument();
  });

  it("explains a bank step that couldn't be opened", async () => {
    api.link.mockResolvedValue(EUR_LINK);
    api.status.mockResolvedValue(payment({ method: "open_banking" }));
    renderPage({ paymentId: PAY_ID, bankUnavailable: true });
    expect(await screen.findByText("We couldn’t open your bank")).toBeInTheDocument();
  });

  it("offers no retry when the link can no longer be paid", async () => {
    api.link.mockResolvedValue({ ...CAD_LINK, status: "paid" });
    api.status.mockResolvedValue(payment({ status: "failed" }));
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("Payment didn’t go through")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
