// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PayError, type PayOption, type PublicEstimate, type PublicLink, type PublicPayment } from "@/lib/services/paymentLinks";
import PayPage from "./PayPage";

const api = vi.hoisted(() => ({
  link: vi.fn(),
  start: vi.fn(),
  status: vi.fn(),
  instructions: vi.fn(),
  quote: vi.fn(),
  estimate: vi.fn(),
  collectNetworks: vi.fn(),
  collectQuote: vi.fn(),
}));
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
/** A USD link where the customer picks the amount, payable from Kenya in shillings. */
const USD_OPEN_LINK: PublicLink = {
  ...EUR_LINK,
  title: "Kenya order",
  description: null,
  amount: "0.00",
  currency: "USD",
  amountMode: "open",
  minAmount: "5.00",
  maxAmount: "5000.00",
  methods: ["bank_transfer"],
  allowCrossCurrency: true,
  payCurrencies: ["KES"],
  payOptions: [opt("US", "USD", ["bank_transfer"]), opt("KE", "KES", ["momo", "mpesa", "bank_transfer"])],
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

const inFuture = () => new Date(Date.now() + 4 * 60_000).toISOString();
const QUOTE = {
  quote_id: "plq_bbbbbbbbbbbbbbbbbbbbbbbb",
  pay_amount: "13420.40",
  pay_currency: "KES",
  receive_amount: "140.00",
  receive_currency: "CAD",
  rate: "95.86",
  expires_at: inFuture(),
};
const estimateOf = (over: Partial<PublicEstimate> = {}): PublicEstimate => ({
  payAmount: "13420.40",
  payCurrency: "KES",
  receiveAmount: "140.00",
  receiveCurrency: "CAD",
  rate: "95.86",
  fee: "0.00",
  exact: false,
  ...over,
});
/** 3,250.00 KES buys 25.14 USD at 129.25. */
const KE_ESTIMATE = estimateOf({ payAmount: "3250.00", receiveAmount: "25.14", receiveCurrency: "USD", rate: "129.25" });

function renderPage(props: Partial<Parameters<typeof PayPage>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PayPage linkId={LINK_ID} {...props} />
    </QueryClientProvider>,
  );
}

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const pick = async (name: RegExp) => fireEvent.click(await screen.findByRole("radio", { name }));
const step = (name: string) => screen.getByRole("region", { name });
const next = () => press("Continue");

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  window.history.replaceState(null, "", `/pay/${LINK_ID}`);
  api.status.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
});

describe("PayPage — what the payer sees first", () => {
  it("shows who is asking, how much, where they pay from, and the ways to pay before anything else", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    expect(await screen.findByRole("heading", { name: "Workshop seat" })).toBeInTheDocument();
    expect(screen.getAllByText("Acme Trading").length).toBeGreaterThan(0);
    expect(within(step("Amount due")).getByText("140.00")).toBeInTheDocument();
    expect(within(step("Amount due")).getByText("You pay in CAD. No conversion, no fee.")).toBeInTheDocument();
    expect(screen.getByText("Canada")).toBeInTheDocument();
    expect(step("Pay with")).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("radio", { name: /Interac e-Transfer.*Minutes/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Bank transfer.*1 to 2 days/ })).toBeInTheDocument();
    // No details are asked for until the payer has chosen how to pay.
    expect(screen.queryByLabelText("Your name")).toBeNull();
    expect(step("Your details")).not.toHaveAttribute("aria-current");
  });

  it("selects nothing for the payer when there is a choice, and waits for one", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    const interac = await screen.findByRole("radio", { name: /Interac/ });
    expect(interac).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    fireEvent.click(interac);
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("selects the only way to pay", async () => {
    api.link.mockResolvedValue(KES_LINK);
    renderPage();
    expect(await screen.findByRole("radio", { name: /M-Pesa/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("keeps the country the payer picked after they try another way", async () => {
    api.link.mockResolvedValue(USD_OPEN_LINK);
    const view = renderPage({ detectedCountry: "US" });
    expect(await screen.findByRole("button", { name: "Change country" })).toHaveTextContent("United States of America");
    fireEvent.click(screen.getByRole("button", { name: "Change country" }));
    fireEvent.click(await screen.findByRole("button", { name: /Kenya/ }));
    expect(await screen.findByRole("button", { name: "Change country" })).toHaveTextContent("Kenya");
    view.unmount();
    renderPage({ detectedCountry: "US" });
    expect(await screen.findByRole("button", { name: "Change country" })).toHaveTextContent("Kenya");
  });

  it("names each network once: one M-Pesa row in Kenya, never a generic mobile money beside it", async () => {
    api.link.mockResolvedValue({ ...KES_LINK, payOptions: [opt("KE", "KES", ["momo", "mpesa", "bank_transfer"])] });
    renderPage();
    await screen.findByRole("radio", { name: /M-Pesa/ });
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual([
      "M-PesaInstantPrompt on your phone",
      "Bank transfer1 to 2 daysFrom your banking app",
    ]);
  });

  it("lists Tanzania's networks by name and sends the one picked", async () => {
    api.link.mockResolvedValue({ ...KES_LINK, currency: "TZS", amount: "50000.00", payOptions: [opt("TZ", "TZS", ["momo"])] });
    api.start.mockResolvedValue(payment({ method: "momo", next: "ussd" }));
    renderPage();
    await pick(/Tigo Pesa/);
    expect(screen.getAllByRole("radio").map((r) => r.textContent?.replace(/Instant.*/, ""))).toEqual(["Airtel Money", "Tigo Pesa", "Halopesa"]);
    next();
    type("Tigo Pesa number", "0744 123 456");
    type("Your name", "Neema Mushi");
    press("Pay 50,000.00 TZS");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.start).toHaveBeenCalledWith(LINK_ID, {
      method: "momo",
      payer: { name: "Neema Mushi", phone: "+255744123456", channel: "TZ-TIGO-C2B" },
    });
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
    const mboka = screen.getByRole("link", { name: /Mboka/ });
    expect(mboka).toHaveAttribute("href", "https://www.mboka.finance");
    expect(mboka).toHaveAttribute("target", "_blank");
    const powered = screen.getByRole("link", { name: "Powered by ElementPay" });
    expect(powered).toHaveAttribute("href", "https://www.elementpay.net");
    expect(powered).toHaveAttribute("target", "_blank");
  });

  it("fails closed when the link can't be loaded", async () => {
    api.link.mockRejectedValue(new Error("This payment link doesn't exist."));
    renderPage();
    expect(await screen.findByText("This payment link isn’t available")).toBeInTheDocument();
    expect(screen.getByText("This payment link doesn't exist.")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it.each([
    ["paused", "This link isn’t taking payments right now"],
    ["paid", "This link has already been paid"],
    ["expired", "This link has expired"],
  ] as const)("takes no payment on a %s link", async (status, title) => {
    api.link.mockResolvedValue({ ...EUR_LINK, status });
    renderPage();
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });
});

describe("PayPage — paying from a country", () => {
  it("starts on the payer's own country and shows what they pay in their currency straight away", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    api.estimate.mockResolvedValue(estimateOf());
    renderPage({ detectedCountry: "KE" });
    expect(await screen.findByRole("button", { name: "Change country" })).toHaveTextContent("Kenya");
    expect(screen.getByRole("radio", { name: /M-Pesa/ })).toBeInTheDocument();
    expect(screen.queryByText("Interac e-Transfer")).toBeNull();
    const due = step("Amount due");
    expect(await within(due).findByText("13,420.40")).toBeInTheDocument();
    expect(within(due).getByText("1 CAD = 95.86 KES")).toBeInTheDocument();
    expect(within(due).getByText("No fee")).toBeInTheDocument();
    expect(within(due).getByText("Acme Trading gets")).toBeInTheDocument();
    expect(api.estimate).toHaveBeenCalledWith(LINK_ID, { method: "mpesa", pay_currency: "KES", country_code: "KE" });
    // Nothing is locked while the payer is only looking.
    expect(api.quote).not.toHaveBeenCalled();
  });

  it("asks for the country first when it can't tell and the currencies differ", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    renderPage({ detectedCountry: "BR" });
    expect(await screen.findByRole("heading", { name: "Where are you paying from?" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Canada/ }));
    expect(await screen.findByRole("radio", { name: /Interac/ })).toBeInTheDocument();
  });

  it("lets the payer change country, and the ways to pay follow", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    api.estimate.mockResolvedValue(estimateOf());
    renderPage({ detectedCountry: "CA" });
    await pick(/Interac/);
    fireEvent.click(screen.getByRole("button", { name: "Change country" }));
    const sheet = await screen.findByRole("dialog", { name: "Where are you paying from?" });
    fireEvent.click(within(sheet).getByRole("button", { name: /Kenya/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("radio", { name: /M-Pesa/ })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Interac/ })).toBeNull();
  });

  it("shows the country without a way to change it on a one-country link", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    expect(await screen.findByText("Canada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change country" })).toBeNull();
  });
});

describe("PayPage — the amount", () => {
  async function toAmount() {
    api.link.mockResolvedValue(USD_OPEN_LINK);
    renderPage({ detectedCountry: "KE" });
    await pick(/M-Pesa/);
    next();
  }

  it("shows the rate, the fee and both totals as the payer types in their own currency", async () => {
    api.estimate.mockResolvedValue(KE_ESTIMATE);
    await toAmount();
    expect(screen.getByText("Type an amount to see the rate, the fee and what you pay.")).toBeInTheDocument();
    expect(api.estimate).not.toHaveBeenCalled();
    type(/^You pay/, "3,250");
    const totals = await screen.findByLabelText("What you pay");
    expect(api.estimate).toHaveBeenCalledWith(LINK_ID, { method: "mpesa", pay_currency: "KES", country_code: "KE", amount: "3250.00", side: "pay" });
    expect(within(totals).getByText("1 USD = 129.25 KES")).toBeInTheDocument();
    expect(within(totals).getByText("No fee")).toBeInTheDocument();
    expect(within(totals).getByText("3,250.00")).toBeInTheDocument();
    expect(within(totals).getByText("25.14")).toBeInTheDocument();
  });

  it("lets the payer type in the link's currency instead, keeping the same money", async () => {
    api.estimate.mockResolvedValue(KE_ESTIMATE);
    await toAmount();
    type(/^You pay/, "3250");
    await screen.findByLabelText("What you pay");
    api.estimate.mockResolvedValue(estimateOf({ payAmount: "3249.35", receiveAmount: "25.14", receiveCurrency: "USD", rate: "129.25" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Type the amount in" })).getByRole("button", { name: "USD" }));
    expect(screen.getByLabelText(/^Acme Trading gets/)).toHaveValue("25.14");
    await waitFor(() =>
      expect(api.estimate).toHaveBeenLastCalledWith(LINK_ID, { method: "mpesa", pay_currency: "KES", country_code: "KE", amount: "25.14", side: "receive" }),
    );
    expect(await within(await screen.findByLabelText("What you pay")).findByText("3,249.35")).toBeInTheDocument();
  });

  it("says what is wrong with the amount under the field and does not move on", async () => {
    api.estimate.mockRejectedValue(new PayError("The least you can pay is 5.00 USD.", 400, "amount"));
    await toAmount();
    type(/^You pay/, "100");
    expect(await screen.findByText("The least you can pay is 5.00 USD.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^You pay/)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    expect(step("Amount")).toHaveAttribute("aria-current", "step");
  });

  it("asks for an amount before moving on", async () => {
    await toAmount();
    next();
    expect(await screen.findByText("Enter an amount like 25.00.")).toBeInTheDocument();
    type(/^You pay/, "abc");
    expect(screen.getByText("Enter an amount like 25.00.")).toBeInTheDocument();
    expect(api.estimate).not.toHaveBeenCalled();
  });

  it("checks the limits itself when nothing is converted, and sends the typed amount", async () => {
    api.link.mockResolvedValue({ ...KES_LINK, amount: "0.00", amountMode: "open", minAmount: "500.00", maxAmount: "150000.00" });
    api.start.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    renderPage();
    await screen.findByRole("radio", { name: /M-Pesa/ });
    next();
    expect(screen.getByText("You pay in KES. No conversion, no fee.")).toBeInTheDocument();
    type(/^You pay/, "100");
    next();
    expect(screen.getByText("The least you can pay is 500.00 KES.")).toBeInTheDocument();
    type(/^You pay/, "200000");
    expect(screen.getByText("The most you can pay is 150,000.00 KES.")).toBeInTheDocument();
    type(/^You pay/, "1,250.5");
    next();
    type("M-Pesa number", "0712345678");
    type("Your name", "Amina Yusuf");
    press("Pay 1,250.50 KES");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.start).toHaveBeenCalledWith(LINK_ID, { method: "mpesa", payer: { name: "Amina Yusuf", phone: "+254712345678" }, amount: "1250.50" });
    expect(api.estimate).not.toHaveBeenCalled();
    expect(api.quote).not.toHaveBeenCalled();
  });

  it("lets the payer go back and edit a finished step", async () => {
    api.estimate.mockResolvedValue(KE_ESTIMATE);
    await toAmount();
    type(/^You pay/, "3250");
    await screen.findByLabelText("What you pay");
    next();
    expect(step("Your details")).toHaveAttribute("aria-current", "step");
    expect(within(step("Pay with")).getByText("M-Pesa")).toBeInTheDocument();
    press("Edit amount");
    expect(screen.getByLabelText(/^You pay/)).toHaveValue("3250");
    press("Edit pay with");
    expect(screen.getByRole("radio", { name: /M-Pesa/ })).toHaveAttribute("aria-checked", "true");
  });
});

describe("PayPage — locking the amount when the payer pays", () => {
  async function toPay() {
    api.link.mockResolvedValue(USD_OPEN_LINK);
    api.estimate.mockResolvedValue(KE_ESTIMATE);
    api.start.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    renderPage({ detectedCountry: "KE" });
    await pick(/M-Pesa/);
    next();
    type(/^You pay/, "3250");
    await screen.findByLabelText("What you pay");
    next();
    type("M-Pesa number", "0712 345 678");
    type("Your name", "Amina Yusuf");
  }
  const locked = (pay_amount: string, expires_at = inFuture()) => ({
    ...QUOTE,
    pay_amount,
    receive_amount: "25.14",
    receive_currency: "USD",
    rate: "129.25",
    expires_at,
  });

  it("pays in one press when the locked amount is the one on the button", async () => {
    api.quote.mockResolvedValue(locked("3250.00"));
    await toPay();
    press("Pay 3,250.00 KES");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.quote).toHaveBeenCalledWith(LINK_ID, { pay_currency: "KES", method: "mpesa", amount: "25.14" });
    expect(api.start).toHaveBeenCalledWith(LINK_ID, {
      method: "mpesa",
      payer: { name: "Amina Yusuf", phone: "+254712345678" },
      quote_id: QUOTE.quote_id,
      amount: "25.14",
    });
    expect(await screen.findByText("Check your phone")).toBeInTheDocument();
    expect(screen.getByText("+254712345678")).toBeInTheDocument();
    expect(window.location.search).toBe(`?payment=${PAY_ID}`);
  });

  it("shows the new amount and asks again when the rate moved, charging nothing until then", async () => {
    api.quote.mockResolvedValue(locked("3262.10"));
    await toPay();
    press("Pay 3,250.00 KES");
    const check = await screen.findByRole("region", { name: "Check and pay" });
    expect(within(check).getByText("3,262.10")).toBeInTheDocument();
    expect(within(check).getByText(/The rate moved, so this is the exact amount/)).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();
    press("Pay 3,262.10 KES");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.quote).toHaveBeenCalledTimes(1);
    expect(api.start.mock.calls[0]![1]).toMatchObject({ quote_id: QUOTE.quote_id });
  });

  it("gets a new rate when the held one runs out", async () => {
    api.quote.mockResolvedValueOnce(locked("3262.10", new Date(Date.now() - 1000).toISOString()));
    await toPay();
    press("Pay 3,250.00 KES");
    expect(await screen.findByText("Rate expired")).toBeInTheDocument();
    api.quote.mockResolvedValueOnce(locked("3270.00"));
    press("Get a new rate");
    expect(await screen.findByRole("button", { name: "Pay 3,270.00 KES" })).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();
  });
});

describe("PayPage — when something goes wrong", () => {
  async function toPayMpesa() {
    api.link.mockResolvedValue(KES_LINK);
    renderPage();
    await screen.findByRole("radio", { name: /M-Pesa/ });
    next();
    type("M-Pesa number", "0712345678");
    type("Your name", "Amina Yusuf");
  }

  it("shows the backend's reason, keeps what was typed, and lets the payer try again", async () => {
    api.start.mockRejectedValueOnce(new PayError("M-Pesa isn’t answering right now. Try again in a minute.", 502));
    await toPayMpesa();
    press("Pay 2,500.00 KES");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn’t start your payment");
    expect(alert).toHaveTextContent("M-Pesa isn’t answering right now. Try again in a minute.");
    // A started payment may have reached the phone: we don't claim nothing was taken.
    expect(alert).not.toHaveTextContent("haven’t been charged");
    expect(screen.getByLabelText("Your name")).toHaveValue("Amina Yusuf");
    expect(screen.getByLabelText("M-Pesa number")).toHaveValue("712345678");
    api.start.mockResolvedValueOnce(payment({ method: "mpesa", next: "ussd" }));
    press("Pay 2,500.00 KES");
    expect(await screen.findByText("Check your phone")).toBeInTheDocument();
    expect(api.start).toHaveBeenCalledTimes(2);
  });

  it("puts a phone problem the backend found under the phone field", async () => {
    api.start.mockRejectedValueOnce(new PayError("That number can’t receive M-Pesa prompts.", 400, "phone"));
    await toPayMpesa();
    press("Pay 2,500.00 KES");
    expect(await screen.findByText("That number can’t receive M-Pesa prompts.")).toBeInTheDocument();
    const field = screen.getByLabelText("M-Pesa number");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription("That number can’t receive M-Pesa prompts.");
    fireEvent.change(field, { target: { value: "0722000111" } });
    expect(screen.queryByText("That number can’t receive M-Pesa prompts.")).toBeNull();
  });

  it("takes the payer back to the amount when the backend refuses it", async () => {
    api.link.mockResolvedValue(USD_OPEN_LINK);
    api.estimate.mockResolvedValue(KE_ESTIMATE);
    api.quote.mockRejectedValue(new PayError("The most you can pay is 5,000.00 USD.", 400, "amount"));
    renderPage({ detectedCountry: "KE" });
    await pick(/M-Pesa/);
    next();
    type(/^You pay/, "3250");
    await screen.findByLabelText("What you pay");
    next();
    type("M-Pesa number", "0712345678");
    type("Your name", "Amina Yusuf");
    press("Pay 3,250.00 KES");
    expect(await screen.findByText("The most you can pay is 5,000.00 USD.")).toBeInTheDocument();
    expect(step("Amount")).toHaveAttribute("aria-current", "step");
    expect(screen.getByLabelText(/^You pay/)).toHaveAttribute("aria-invalid", "true");
    expect(api.start).not.toHaveBeenCalled();
  });

  it("stops at the first empty field instead of sending a bad request", async () => {
    api.link.mockResolvedValue(KES_LINK);
    renderPage();
    await screen.findByRole("radio", { name: /M-Pesa/ });
    next();
    press("Pay 2,500.00 KES");
    expect(screen.getByText("Enter the number that will pay.")).toBeInTheDocument();
    expect(screen.getByText("Enter your name.")).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();
  });

  it("offers a retry when the amount can't be worked out", async () => {
    api.link.mockResolvedValue(CAD_KES_LINK);
    api.estimate.mockRejectedValueOnce(new PayError("We couldn’t reach Mboka. Check your connection and try again."));
    renderPage({ detectedCountry: "KE" });
    expect(await screen.findByText("We couldn’t work out what you pay")).toBeInTheDocument();
    api.estimate.mockResolvedValue(estimateOf());
    press("Try again");
    expect(await within(step("Amount due")).findByText("13,420.40")).toBeInTheDocument();
  });

  it("does not send twice when the payer presses twice", async () => {
    let finish: (p: PublicPayment) => void = () => undefined;
    api.start.mockReturnValue(new Promise<PublicPayment>((resolve) => (finish = resolve)));
    await toPayMpesa();
    press("Pay 2,500.00 KES");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    fireEvent.submit(document.querySelector("form")!);
    expect(api.start).toHaveBeenCalledTimes(1);
    finish(payment({ method: "mpesa", next: "ussd" }));
    expect(await screen.findByText("Check your phone")).toBeInTheDocument();
  });
});

describe("PayPage — only the details a method needs", () => {
  it("asks mobile money payers for a phone and a name, and never requires an email", async () => {
    api.link.mockResolvedValue(KES_LINK);
    api.start.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    renderPage();
    await screen.findByRole("radio", { name: /M-Pesa/ });
    next();
    expect(screen.getByText("+254")).toBeInTheDocument();
    expect(screen.getByText("We send the prompt to this phone.")).toBeInTheDocument();
    // An email is offered for a receipt, never required.
    expect(screen.getByLabelText(/Email for your receipt/)).not.toBeRequired();
    expect(screen.getByText("Leave it empty if you don’t need a receipt.")).toBeInTheDocument();
    type("M-Pesa number", "0712345678");
    type("Your name", "Amina Yusuf");
    press("Pay 2,500.00 KES");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.start).toHaveBeenCalledWith(LINK_ID, { method: "mpesa", payer: { name: "Amina Yusuf", phone: "+254712345678" } });
  });

  it("sends a mobile money payer's email when they give one, so they get a receipt", async () => {
    api.link.mockResolvedValue(KES_LINK);
    api.start.mockResolvedValue(payment({ method: "mpesa", next: "ussd" }));
    api.status.mockResolvedValue(payment({ method: "mpesa", status: "paid" }));
    renderPage();
    await screen.findByRole("radio", { name: /M-Pesa/ });
    next();
    type("M-Pesa number", "0712345678");
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@");
    press("Pay 2,500.00 KES");
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();
    type(/Email for your receipt/, " amina@example.com ");
    press("Pay 2,500.00 KES");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.start).toHaveBeenCalledWith(LINK_ID, {
      method: "mpesa",
      payer: { name: "Amina Yusuf", email: "amina@example.com", phone: "+254712345678" },
    });
    expect(await screen.findByText("Payment received")).toBeInTheDocument();
    expect(screen.getByText(/emailing your receipt to/)).toHaveTextContent("amina@example.com");
  });

  it("promises no receipt to a payer who gave no email", async () => {
    api.link.mockResolvedValue(KES_LINK);
    api.status.mockResolvedValue(payment({ method: "mpesa", status: "paid" }));
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("Payment received")).toBeInTheDocument();
    expect(screen.queryByText(/emailing your receipt/)).toBeNull();
  });

  it("asks Interac payers for the email the request goes to", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    api.start.mockResolvedValue(payment({ next: "interac_email" }));
    api.status.mockResolvedValue(payment({ next: "interac_email" }));
    renderPage();
    await pick(/Interac/);
    next();
    expect(screen.queryByLabelText(/number/)).toBeNull();
    press("Pay 140.00 CAD");
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    type("Your name", " Dana Lee ");
    type(/Email for the Interac request/, "dana@example.com");
    press("Pay 140.00 CAD");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.start).toHaveBeenCalledWith(LINK_ID, { method: "interac", payer: { name: "Dana Lee", email: "dana@example.com" } });
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(screen.getByText("dana@example.com")).toBeInTheDocument();
  });

  it("names the button after what a bank transfer does next", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    renderPage();
    await pick(/Bank transfer/);
    next();
    expect(screen.getByRole("button", { name: "Get bank details" })).toBeInTheDocument();
  });

  it("sends the payer's bank country with a EUR bank payment and hands off to the bank", async () => {
    const navigate = vi.fn();
    api.link.mockResolvedValue(EUR_LINK);
    api.start.mockResolvedValue(payment({ method: "open_banking", next: "checkout" }));
    renderPage({ detectedCountry: "FR", navigate });
    await screen.findByRole("radio", { name: /Pay by bank/ });
    next();
    type("Your name", "Anna Schmidt");
    type(/Email for your receipt/, "anna@example.com");
    press("Continue to your bank");
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/api/pay/${LINK_ID}/payments/${PAY_ID}/checkout`));
    expect(api.start).toHaveBeenCalledWith(LINK_ID, {
      method: "open_banking",
      payer: { name: "Anna Schmidt", email: "anna@example.com" },
      country_code: "FR",
    });
  });

  it("asks wallet payers for a name, with an email only if they want a receipt", async () => {
    api.link.mockResolvedValue({ ...EUR_LINK, currency: "USDT", methods: ["bank_transfer"], payOptions: [opt(null, "USDT", ["bank_transfer"])] });
    api.start.mockResolvedValue(payment({ method: "bank_transfer", next: "instructions" }));
    renderPage();
    expect(await screen.findByRole("radio", { name: /Wallet transfer.*Minutes/ })).toBeInTheDocument();
    next();
    expect(screen.getByLabelText(/Email for your receipt/)).toHaveValue("");
    expect(screen.queryByLabelText(/number/)).toBeNull();
    type("Your name", "Amina Yusuf");
    press("Get wallet address");
    await waitFor(() => expect(api.start).toHaveBeenCalledWith(LINK_ID, { method: "bank_transfer", payer: { name: "Amina Yusuf" } }));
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
    expect(await screen.findByRole("radiogroup", { name: "Pay with" })).toBeInTheDocument();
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
    expect(api.instructions).not.toHaveBeenCalled();
  });

  it("loads transfer details when the status poll leaves them out", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    api.status.mockResolvedValue(payment({ method: "bank_transfer", next: "instructions" }));
    api.instructions.mockResolvedValue({
      reference: "MBK7QK2X9P4A",
      amount: "140.00",
      currency: "CAD",
      fields: [
        { label: "Bank", value: "Example Bank" },
        { label: "Account number", value: "000111222333" },
      ],
    });
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("Example Bank")).toBeInTheDocument();
    expect(screen.getByText("000111222333")).toBeInTheDocument();
    expect(api.instructions).toHaveBeenCalledWith(LINK_ID, PAY_ID);
  });

  it("offers another try when transfer details cannot be loaded", async () => {
    api.link.mockResolvedValue(CAD_LINK);
    api.status.mockResolvedValue(payment({ method: "bank_transfer", next: "instructions" }));
    api.instructions.mockRejectedValue(new Error("We couldn't load this payment. Try again in a few minutes."));
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("We couldn’t load the transfer details", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
    expect(screen.queryByText("Use the details from the previous step and include the payment reference.")).not.toBeInTheDocument();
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

describe("PayPage — paying from another African country", () => {
  /** Every collection country with its currency, the code shown, and a local number as people type it. */
  const COUNTRIES = [
    ["KE", "KES", "254", "0712 345 678", "+254712345678"],
    ["TZ", "TZS", "255", "0744123456", "+255744123456"],
    ["UG", "UGX", "256", "0772 123 456", "+256772123456"],
    ["NG", "NGN", "234", "08012345678", "+2348012345678"],
    ["RW", "RWF", "250", "0781234567", "+250781234567"],
    ["ZM", "ZMW", "260", "0971234567", "+260971234567"],
    ["MW", "MWK", "265", "0991234567", "+265991234567"],
    ["BW", "BWP", "267", "71234567", "+26771234567"],
    ["CM", "XAF", "237", "671234567", "+237671234567"],
    ["SN", "XOF", "221", "77 123 45 67", "+221771234567"],
    ["TG", "XOF", "228", "90123456", "+22890123456"],
    ["ZA", "ZAR", "27", "082 123 4567", "+27821234567"],
    // These three keep the leading 0: it is part of the number.
    ["CG", "XAF", "242", "066123456", "+242066123456"],
    ["CI", "XOF", "225", "0712345678", "+2250712345678"],
    ["BJ", "XOF", "229", "0197123456", "+2290197123456"],
  ] as const;

  const linkFor = (country: string, currency: string, methods = ["momo_collect"]): PublicLink => ({
    ...EUR_LINK,
    title: "Design sprint",
    description: null,
    amount: "500.00",
    currency: "USDT",
    methods: ["bank_transfer", ...methods],
    payOptions: [opt(null, "USDT", ["bank_transfer"]), opt(country, currency, methods), opt("GH", "GHS", ["bank_transfer"])],
  });
  const UG_LINK = linkFor("UG", "UGX", ["momo_collect", "bank_collect"]);
  const quoteIn = (currency: string, pay_amount = "1868500.00") => ({
    quote_id: "plq_cccccccccccccccccccccccc",
    pay_amount,
    pay_currency: currency,
    receive_amount: "500.00",
    receive_currency: "USDT",
    rate: "3700",
    expires_at: inFuture(),
  });
  const momoNetworks = (currency = "UGX", needsAdditionalId: string | null = null) => ({
    currency,
    networks: [
      { id: "net_mtn", name: "MTN Mobile Money", minAmount: null, maxAmount: null },
      { id: "net_airtel", name: "Airtel Money", minAmount: null, maxAmount: null },
    ],
    needsAdditionalId,
  });
  const bankNetworks = (currency = "UGX", needsAdditionalId: string | null = null) => ({
    currency,
    networks: [
      { id: "bank_stanbic", name: "Stanbic Bank", minAmount: null, maxAmount: null },
      { id: "bank_absa", name: "Absa", minAmount: null, maxAmount: null },
    ],
    needsAdditionalId,
  });
  const IDENTITY = { dob: "1991-03-14", id_type: "national_id", id_number: "CM91081234", address: "Plot 4 Kampala Road, Kampala" };

  function networksBy(momo: unknown, bank: unknown = bankNetworks()) {
    api.collectNetworks.mockImplementation((_id: string, _country: string, method: string) =>
      Promise.resolve(method === "bank_collect" ? bank : momo),
    );
  }

  function fillIdentity() {
    type("Date of birth", "1991-03-14");
    type("ID number", "CM91081234");
    type("Home address", "Plot 4 Kampala Road, Kampala");
  }

  beforeEach(() => {
    api.estimate.mockResolvedValue(estimateOf({ payAmount: "1850000.00", payCurrency: "UGX", receiveAmount: "500.00", receiveCurrency: "USDT", rate: "3700", fee: null }));
  });

  it.each(COUNTRIES)("sends a %s number the way the payer typed it as the right international number", async (country, currency, dial, typed, e164) => {
    api.link.mockResolvedValue(linkFor(country, currency));
    networksBy(momoNetworks(currency));
    api.collectQuote.mockResolvedValue(quoteIn(currency));
    renderPage({ detectedCountry: country });
    await pick(/MTN Mobile Money/);
    next();
    expect(screen.getByText(`+${dial}`)).toBeInTheDocument();
    type("MTN Mobile Money number", typed);
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@example.com");
    next();
    expect(screen.queryByText(/Too short|Too long|isn’t a/)).toBeNull();
    fillIdentity();
    press("See what you’ll pay");
    await waitFor(() => expect(api.collectQuote).toHaveBeenCalledTimes(1));
    expect(api.collectQuote).toHaveBeenCalledWith(LINK_ID, {
      method: "momo_collect",
      country_code: country,
      network_id: "net_mtn",
      phone: e164,
      payer: { name: "Amina Yusuf", email: "amina@example.com" },
      identity: IDENTITY,
    });
  });

  it.each([
    ["with the country code and spaces", "+256 772 123 456"],
    ["with 00 and the country code", "00256772123456"],
    ["with the country code and no plus", "256772123456"],
    ["without the leading 0", "772123456"],
    ["with dashes and brackets", "(0772) 123-456"],
  ])("accepts a Ugandan number typed %s", async (_how, typed) => {
    api.link.mockResolvedValue(UG_LINK);
    networksBy(momoNetworks());
    api.collectQuote.mockResolvedValue(quoteIn("UGX"));
    renderPage({ detectedCountry: "UG" });
    await pick(/MTN Mobile Money/);
    next();
    type("MTN Mobile Money number", typed);
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@example.com");
    next();
    fillIdentity();
    press("See what you’ll pay");
    await waitFor(() => expect(api.collectQuote).toHaveBeenCalledTimes(1));
    expect(api.collectQuote.mock.calls[0]![1]).toMatchObject({ phone: "+256772123456" });
  });

  it.each([
    ["one digit short", "077212345", /Too short/],
    ["one digit long", "07721234567", /Too long/],
    ["from another country", "+254712345678", /isn’t a \+256 number/],
  ])("catches a number that is %s before anything is sent, and says how to write it", async (_what, typed, message) => {
    api.link.mockResolvedValue(UG_LINK);
    networksBy(momoNetworks());
    renderPage({ detectedCountry: "UG" });
    await pick(/MTN Mobile Money/);
    next();
    const field = screen.getByLabelText("MTN Mobile Money number");
    fireEvent.change(field, { target: { value: typed } });
    // The payer hears about it as soon as they leave the field, not at the end.
    fireEvent.blur(field);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByText(/\+256712345678/)).toBeInTheDocument();
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@example.com");
    next();
    expect(step("Your details")).toHaveAttribute("aria-current", "step");
    expect(api.collectQuote).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "0772123456" } });
    expect(screen.queryByText(message)).toBeNull();
  });

  it("names the country's networks, then asks for details, the ID check, and shows the exact amount before the prompt", async () => {
    api.link.mockResolvedValue(UG_LINK);
    networksBy(momoNetworks());
    api.collectQuote.mockResolvedValue(quoteIn("UGX"));
    api.start.mockResolvedValue(payment({ method: "momo_collect", next: "ussd" }));
    api.status.mockResolvedValue(payment({ method: "momo_collect", next: "ussd" }));
    renderPage({ detectedCountry: "UG" });
    await screen.findByRole("radio", { name: /MTN Mobile Money/ });
    expect(screen.getAllByRole("radio").map((r) => r.textContent?.replace(/(Instant|1 to 2 days).*/, ""))).toEqual(["MTN Mobile Money", "Airtel Money", "Bank transfer"]);
    expect(within(step("ID check")).getByText("Required in Uganda")).toBeInTheDocument();
    // The fee comes from the payer's network, so we don't guess it.
    expect(await within(step("Amount due")).findByText("Shown before you pay")).toBeInTheDocument();
    expect(api.estimate).toHaveBeenCalledWith(LINK_ID, { method: "momo_collect", pay_currency: "UGX", country_code: "UG" });

    await pick(/Airtel Money/);
    next();
    type("Airtel Money number", "0752 123 456");
    type("Your name", "Amina");
    type(/Email for your receipt/, "amina@example.com");
    next();
    expect(screen.getByText("Enter your first and last name.")).toBeInTheDocument();
    type("Your name", "Amina Yusuf");
    next();
    expect(screen.getByText(/Payments from Uganda need an ID check/)).toBeInTheDocument();
    press("See what you’ll pay");
    expect(screen.getByText("Enter your date of birth.")).toBeInTheDocument();
    expect(api.collectQuote).not.toHaveBeenCalled();
    fillIdentity();
    press("See what you’ll pay");

    const check = await screen.findByRole("region", { name: "Check and pay" });
    expect(within(check).getByText("1,868,500.00")).toBeInTheDocument();
    expect(within(check).getByText(/with your network’s fee included/)).toBeInTheDocument();
    // The estimate is gone from the page once the real amount is known.
    expect(within(step("Amount due")).getByText("1,868,500.00")).toBeInTheDocument();
    expect(within(step("Amount due")).getByText("Included in what you pay")).toBeInTheDocument();
    expect(screen.queryByText("1,850,000.00")).toBeNull();
    expect(api.start).not.toHaveBeenCalled();
    press("Pay 1,868,500.00 UGX");
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.start).toHaveBeenCalledWith(LINK_ID, {
      method: "momo_collect",
      payer: { name: "Amina Yusuf", email: "amina@example.com", phone: "+256752123456" },
      quote_id: "plq_cccccccccccccccccccccccc",
    });
    expect(await screen.findByText("Check your phone")).toBeInTheDocument();
    expect(screen.getByText(/an Airtel Money prompt|a Airtel Money prompt/)).toBeInTheDocument();
  });

  it("asks Nigerian payers for their BVN and sends it", async () => {
    api.link.mockResolvedValue(linkFor("NG", "NGN"));
    networksBy(momoNetworks("NGN", "bvn"));
    api.collectQuote.mockResolvedValue(quoteIn("NGN", "770000.00"));
    renderPage({ detectedCountry: "NG" });
    await pick(/MTN Mobile Money/);
    next();
    type("MTN Mobile Money number", "0801 234 5678");
    type("Your name", "Ada Obi");
    type(/Email for your receipt/, "ada@example.com");
    next();
    fillIdentity();
    press("See what you’ll pay");
    expect(screen.getByText("Enter your BVN.")).toBeInTheDocument();
    type("BVN", "22212345678");
    press("See what you’ll pay");
    await waitFor(() => expect(api.collectQuote).toHaveBeenCalledTimes(1));
    expect(api.collectQuote.mock.calls[0]![1]).toMatchObject({
      phone: "+2348012345678",
      identity: { ...IDENTITY, additional_id_number: "22212345678" },
    });
  });

  it("lets the payer pay from their bank: bank, phone, name and email, then the account to send to", async () => {
    api.link.mockResolvedValue(UG_LINK);
    networksBy(momoNetworks());
    api.collectQuote.mockResolvedValue(quoteIn("UGX"));
    api.start.mockResolvedValue(payment({ method: "bank_collect", next: "instructions" }));
    api.status.mockResolvedValue(
      payment({
        method: "bank_collect",
        next: "instructions",
        instructions: { reference: "MBK7QK2X9P4A", amount: "1868500.00", currency: "UGX", fields: [{ label: "Account number", value: "9030012345678" }] },
      }),
    );
    renderPage({ detectedCountry: "UG" });
    await pick(/Bank transfer/);
    next();
    next();
    expect(screen.getByText("Choose your bank.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Your bank/ }));
    fireEvent.click(await screen.findByRole("option", { name: /Stanbic Bank/ }));
    type("Phone number", "0772123456");
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@example.com");
    next();
    fillIdentity();
    press("See what you’ll pay");
    await screen.findByRole("region", { name: "Check and pay" });
    expect(api.collectQuote).toHaveBeenCalledWith(LINK_ID, {
      method: "bank_collect",
      country_code: "UG",
      network_id: "bank_stanbic",
      phone: "+256772123456",
      payer: { name: "Amina Yusuf", email: "amina@example.com" },
      identity: IDENTITY,
    });
    press("Pay 1,868,500.00 UGX");
    expect(await screen.findByText("Send a bank transfer")).toBeInTheDocument();
    expect(screen.getByText("9030012345678")).toBeInTheDocument();
  });

  it("sends the link-currency amount with the quote on a customer-chooses link", async () => {
    api.link.mockResolvedValue({ ...linkFor("UG", "UGX"), amount: "0.00", amountMode: "open", minAmount: "1.00", maxAmount: "1000.00" });
    networksBy(momoNetworks());
    api.estimate.mockResolvedValue(estimateOf({ payAmount: "185000.00", payCurrency: "UGX", receiveAmount: "50.00", receiveCurrency: "USDT", rate: "3700", fee: null }));
    api.collectQuote.mockResolvedValue(quoteIn("UGX", "186850.00"));
    renderPage({ detectedCountry: "UG" });
    await pick(/MTN Mobile Money/);
    next();
    type(/^You pay/, "185000");
    await screen.findByLabelText("What you pay");
    expect(api.estimate).toHaveBeenCalledWith(LINK_ID, { method: "momo_collect", pay_currency: "UGX", country_code: "UG", amount: "185000.00", side: "pay" });
    next();
    type("MTN Mobile Money number", "0772123456");
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@example.com");
    next();
    fillIdentity();
    press("See what you’ll pay");
    await waitFor(() => expect(api.collectQuote).toHaveBeenCalledTimes(1));
    expect(api.collectQuote.mock.calls[0]![1]).toMatchObject({ amount: "50.00", phone: "+256772123456" });
  });

  it("puts a number the collection partner rejects back under the phone field, with everything else kept", async () => {
    api.link.mockResolvedValue(UG_LINK);
    networksBy(momoNetworks());
    api.collectQuote.mockRejectedValueOnce(new PayError("That number is too short. Enter it like +256712345678.", 400, "phone"));
    renderPage({ detectedCountry: "UG" });
    await pick(/MTN Mobile Money/);
    next();
    type("MTN Mobile Money number", "0772123456");
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@example.com");
    next();
    fillIdentity();
    press("See what you’ll pay");
    expect(await screen.findByText("That number is too short. Enter it like +256712345678.")).toBeInTheDocument();
    expect(step("Your details")).toHaveAttribute("aria-current", "step");
    expect(screen.getByLabelText("MTN Mobile Money number")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Your name")).toHaveValue("Amina Yusuf");
    next();
    expect(screen.getByLabelText("ID number")).toHaveValue("CM91081234");
  });

  it("shows the reason when the ID check is refused, and keeps what was typed", async () => {
    api.link.mockResolvedValue(UG_LINK);
    networksBy(momoNetworks());
    api.collectQuote.mockRejectedValueOnce(new PayError("We couldn’t confirm those ID details. Check them and try again.", 400));
    renderPage({ detectedCountry: "UG" });
    await pick(/MTN Mobile Money/);
    next();
    type("MTN Mobile Money number", "0772123456");
    type("Your name", "Amina Yusuf");
    type(/Email for your receipt/, "amina@example.com");
    next();
    fillIdentity();
    press("See what you’ll pay");
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t confirm those ID details. Check them and try again. You haven’t been charged.");
    expect(step("ID check")).toHaveAttribute("aria-current", "step");
    expect(screen.getByLabelText("ID number")).toHaveValue("CM91081234");
    expect(api.start).not.toHaveBeenCalled();
  });

  it("still offers the ways to pay that loaded when one list fails, with a retry for the rest", async () => {
    api.link.mockResolvedValue(UG_LINK);
    api.collectNetworks.mockImplementation((_id: string, _country: string, method: string) =>
      method === "bank_collect" ? Promise.resolve(bankNetworks()) : Promise.reject(new PayError("We couldn’t reach Mboka. Check your connection and try again.")),
    );
    renderPage({ detectedCountry: "UG" });
    expect(await screen.findByText("We couldn’t load every way to pay from Uganda", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Bank transfer/ })).toBeInTheDocument();
    networksBy(momoNetworks());
    press("Try again");
    expect(await screen.findByRole("radio", { name: /MTN Mobile Money/ })).toBeInTheDocument();
    expect(screen.queryByText(/couldn’t load/)).toBeNull();
  });

  it("says so when nothing is available from the country and offers no way to continue", async () => {
    api.link.mockResolvedValue(UG_LINK);
    networksBy({ ...momoNetworks(), networks: [] }, { ...bankNetworks(), networks: [] });
    renderPage({ detectedCountry: "UG" });
    expect(await screen.findByText("Nothing is available from Uganda right now")).toBeInTheDocument();
    expect(screen.getByText("Pick another country, or ask Acme Trading for another way to pay.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("hands off to the network's own page when it needs one, and waits when the payer comes back", async () => {
    const navigate = vi.fn();
    api.link.mockResolvedValue(linkFor("CI", "XOF"));
    networksBy({ currency: "XOF", networks: [{ id: "net_wave", name: "Wave", minAmount: null, maxAmount: null }], needsAdditionalId: null });
    api.collectQuote.mockResolvedValue(quoteIn("XOF", "302500.00"));
    api.start.mockResolvedValue(payment({ method: "momo_collect", next: "checkout" }));
    renderPage({ detectedCountry: "CI", navigate });
    expect(await screen.findByRole("radio", { name: /Wave/ })).toHaveAttribute("aria-checked", "true");
    next();
    type("Wave number", "0712345678");
    type("Your name", "Awa Koné");
    type(/Email for your receipt/, "awa@example.com");
    next();
    fillIdentity();
    press("See what you’ll pay");
    press(await screen.findByRole("button", { name: "Pay 302,500.00 XOF" }).then((b) => b.textContent!));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/api/pay/${LINK_ID}/payments/${PAY_ID}/checkout`));
    expect(api.collectQuote.mock.calls[0]![1]).toMatchObject({ phone: "+2250712345678", network_id: "net_wave" });
  });

  it("waits quietly when the payer comes back from a hosted page", async () => {
    api.link.mockResolvedValue(UG_LINK);
    api.status.mockResolvedValue(payment({ method: "momo_collect", next: "none" }));
    renderPage({ paymentId: PAY_ID });
    expect(await screen.findByText("Confirming your payment")).toBeInTheDocument();
  });
});
