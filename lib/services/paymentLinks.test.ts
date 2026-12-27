import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EUR_BANK_COUNTRIES,
  expiryIso,
  failureView,
  linkAccountChoices,
  linkAccounts,
  linkFormErrors,
  linkLimits,
  linkStatusView,
  methodCta,
  methodLabel,
  needsEmail,
  normalizeAmountInput,
  normalizePublicLink,
  normalizePublicPayment,
  payFromLabel,
  payerErrors,
  payerFormErrors,
  paymentStatusView,
  publicPayApi,
  shareText,
  startPayOption,
  whatsappHref,
  collectDetailErrors,
  collectIdentityErrors,
  methodsForAccount,
  normalizeCollectNetworks,
} from "./paymentLinks";

describe("payment links — accounts and limits", () => {
  it("ready accounts with a live rail can receive a link", () => {
    const out = linkAccounts([
      { id: "a1", entity_id: "e1", currency: "eur", status: "active" },
      { id: "a2", entity_id: "e1", currency: "CAD", status: "active" },
      { id: "a3", entity_id: "e1", currency: "USD", status: "active" },
      { id: "a4", entity_id: "e1", currency: "GBP", status: "pending" },
      { id: null, entity_id: "e1", currency: "GBP", status: "active" },
    ]);
    expect(out.map(({ entityId, accountId, currency, label }) => ({ entityId, accountId, currency, label }))).toEqual([
      { entityId: "e1", accountId: "a1", currency: "EUR", label: "EUR account" },
      { entityId: "e1", accountId: "a2", currency: "CAD", label: "CAD account" },
      { entityId: "e1", accountId: "a3", currency: "USD", label: "USD account" },
    ]);
  });

  it("lists every account for the picker, with eligible rails first", () => {
    const out = linkAccountChoices(
      [
        { id: "usd", entity_id: "e1", currency: "USD", status: "active", display_name: "Payroll" },
        { id: "eur", entity_id: "e1", currency: "EUR", status: "active", display_name: "eur" },
        { id: "cad", entity_id: "e1", currency: "CAD", status: "pending", display_name: "CAD ACCOUNT" },
        { id: "kes", entity_id: "e1", currency: "KES", status: "active", display_name: "KES account" },
      ],
      [{ id: "usdc", entityId: "e1", currency: "USDC", status: "active", network: "stellar", displayName: "USDC Stellar" }],
    );
    expect(out.map((a) => a.accountId)).toEqual(["usd", "eur", "kes", "usdc", "cad"]);
    expect(out[0]).toMatchObject({ eligible: true, label: "Payroll · USD", reason: null });
    expect(out.find((a) => a.accountId === "eur")).toMatchObject({ eligible: true, label: "eur · EUR", reason: null });
    expect(out.find((a) => a.accountId === "usd")).toMatchObject({
      eligible: true,
      reason: null,
    });
    expect(out.find((a) => a.accountId === "cad")).toMatchObject({
      eligible: false,
      reason: "This CAD account isn't ready to receive yet",
    });
    expect(out.find((a) => a.accountId === "usdc")).toMatchObject({
      eligible: true,
      currency: "USDC",
      network: "stellar",
    });
  });

  it("mirrors the backend limits per currency", () => {
    expect(linkLimits("CAD")).toEqual({ min: "1.00", max: "25000.00" });
    expect(linkLimits("eur")).toEqual({ min: "1.00", max: "100000.00" });
    expect(linkLimits("USD")).toEqual({ min: "1.00", max: "100000.00" });
    expect(linkLimits("KES")).toEqual({ min: "20.00", max: "250000.00" });
  });

  it("normalizes typed amounts", () => {
    expect(normalizeAmountInput(" 1,250.5 ")).toBe("1250.50");
    expect(normalizeAmountInput("25")).toBe("25.00");
    expect(normalizeAmountInput("1.234")).toBeNull();
    expect(normalizeAmountInput("abc")).toBeNull();
    expect(normalizeAmountInput("")).toBeNull();
  });

  it("validates the create form", () => {
    expect(linkFormErrors({ title: "Website build", amount: "250", currency: "EUR" })).toEqual({});
    expect(linkFormErrors({ title: " a ", amount: "", currency: "EUR" })).toEqual({
      title: "Give the link a name of at least 2 characters.",
      amount: "Enter an amount like 250.00.",
    });
    expect(linkFormErrors({ title: "Deposit", amount: "30000", currency: "CAD" }).amount).toBe(
      "The most a CAD link can ask for is 25,000.00.",
    );
    expect(linkFormErrors({ title: "Deposit", amount: "0.50", currency: "GBP" }).amount).toBe(
      "The least a GBP link can ask for is 1.00.",
    );
  });
});

describe("payment links — labels", () => {
  it("never names the provider", () => {
    expect(methodLabel("open_banking")).toBe("Pay by bank");
    expect(methodLabel("interac")).toBe("Interac e-Transfer");
    expect(methodLabel("bank_transfer")).toBe("Bank transfer");
    expect(methodLabel("momo")).toBe("Mobile money");
    expect(methodLabel("mpesa")).toBe("M-Pesa");
    expect(methodLabel("crypto")).toBe("Crypto checkout");
    expect(methodLabel("bank_transfer", "USDT")).toBe("Wallet transfer");
    expect(methodLabel("something")).toBe("Bank payment");
  });

  it("maps statuses to a label and tone", () => {
    expect(linkStatusView("active")).toEqual({ label: "Active", tone: "brand" });
    expect(linkStatusView("paused")).toEqual({ label: "Paused", tone: "neutral" });
    expect(linkStatusView("paid")).toEqual({ label: "Paid", tone: "success" });
    expect(paymentStatusView("pending")).toEqual({ label: "Waiting", tone: "warning" });
    expect(paymentStatusView("paid")).toEqual({ label: "Paid", tone: "success" });
    expect(paymentStatusView("failed")).toEqual({ label: "Not paid", tone: "danger" });
    expect(paymentStatusView("expired")).toEqual({ label: "Expired", tone: "neutral" });
  });

  it("offers the EUR bank countries the backend accepts, Germany first", () => {
    expect(EUR_BANK_COUNTRIES[0]).toBe("DE");
    expect(EUR_BANK_COUNTRIES).toContain("FR");
    expect(EUR_BANK_COUNTRIES).not.toContain("GB");
    expect(EUR_BANK_COUNTRIES).toHaveLength(31);
  });
});

describe("payment links — payer page", () => {
  it("validates the payer", () => {
    expect(payerErrors({ name: "Ada Obi", email: "ada@example.com" })).toEqual({});
    expect(payerErrors({ name: " ", email: "ada@" })).toEqual({
      name: "Enter your name.",
      email: "Enter a valid email address.",
    });
  });

  it("fails closed on malformed public links", () => {
    const good = {
      id: "pl_abc",
      business_name: "Acme",
      title: "Build",
      amount: "250.00",
      currency: "EUR",
      status: "active",
      methods: ["open_banking", "card", "bank_transfer"],
    };
    expect(normalizePublicLink(good)).toEqual({
      id: "pl_abc",
      businessName: "Acme",
      title: "Build",
      description: null,
      amount: "250.00",
      currency: "EUR",
      status: "active",
      methods: ["open_banking", "bank_transfer"],
      amountMode: "fixed",
      minAmount: null,
      maxAmount: null,
      expiresAt: null,
      allowCrossCurrency: false,
      payCurrencies: [],
      payOptions: EUR_BANK_COUNTRIES.map((countryCode) => ({
        countryCode,
        currency: "EUR",
        methods: ["open_banking", "bank_transfer"],
      })),
    });
    expect(normalizePublicLink({ ...good, amount: undefined })).toBeNull();
    expect(normalizePublicLink({ ...good, status: "weird" })).toBeNull();
    expect(normalizePublicLink(null)).toBeNull();
  });

  it("fails closed on malformed payments", () => {
    expect(normalizePublicPayment({ id: "plp_1", method: "interac", status: "pending", next: "interac_email" })).toEqual({
      id: "plp_1",
      method: "interac",
      status: "pending",
      next: "interac_email",
      instructions: null,
      failureReason: null,
    });
    expect(normalizePublicPayment({ id: "plp_1", method: "bank_transfer", status: "pending", next: "instructions" })?.next).toBe("instructions");
    expect(normalizePublicPayment({ id: "plp_1", method: "interac", status: "settled" })).toBeNull();
    expect(normalizePublicPayment({ method: "interac", status: "paid" })).toBeNull();
  });
});

describe("publicPayApi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("starts a payment through the same-origin pay route", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "success", message: "ok", data: { id: "plp_1", method: "open_banking", status: "pending", next: "checkout" } }), { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const out = await publicPayApi.start("pl_abc", {
      method: "open_banking",
      payer: { name: "Ada", email: "ada@example.com" },
      country_code: "FR",
    });
    expect(out?.next).toBe("checkout");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/pay/pl_abc/payments");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      method: "open_banking",
      payer: { name: "Ada", email: "ada@example.com" },
      country_code: "FR",
    });
    expect(publicPayApi.checkoutHref("pl_abc", "plp_1")).toBe("/api/pay/pl_abc/payments/plp_1/checkout");
  });

  it("surfaces the backend message on errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: "error", message: "This link can't take payments right now.", data: null }), { status: 409 }),
      ),
    );
    await expect(publicPayApi.link("pl_abc")).rejects.toThrow("This link can't take payments right now.");
  });

  it("encodes ids in the path", () => {
    expect(publicPayApi.checkoutHref("pl_a/b", "plp_c")).toBe("/api/pay/pl_a%2Fb/payments/plp_c/checkout");
  });
});

describe("payment links — where a payer pays from", () => {
  const base = { id: "pl_abc", title: "Seat", amount: "140.00", currency: "CAD", status: "active", methods: ["interac"] };

  it("reads the backend's countries and drops anything it doesn't know", () => {
    const link = normalizePublicLink({
      ...base,
      pay_options: [
        { country_code: "ca", currency: "cad", methods: ["interac", "card"] },
        { country_code: "KE", currency: "KES", methods: ["mpesa"] },
        { country_code: null, currency: "USDC", methods: ["crypto"] },
        { country_code: "Kenya", currency: "KES", methods: ["mpesa"] },
        { country_code: "TZ", currency: "TZS", methods: ["card"] },
        "nope",
      ],
    });
    expect(link?.payOptions).toEqual([
      { countryCode: "CA", currency: "CAD", methods: ["interac"] },
      { countryCode: "KE", currency: "KES", methods: ["mpesa"] },
      { countryCode: null, currency: "USDC", methods: ["crypto"] },
    ]);
  });

  it("builds the same list itself for a backend that sends none", () => {
    const link = normalizePublicLink({ ...base, allow_cross_currency: true, pay_currencies: ["KES"] });
    expect(link?.payOptions).toEqual([
      { countryCode: "CA", currency: "CAD", methods: ["interac"] },
      { countryCode: "KE", currency: "KES", methods: ["momo", "mpesa", "bank_transfer"] },
    ]);
  });

  it("starts on the payer's country, the only currency, or nothing", () => {
    const ca = { countryCode: "CA", currency: "CAD", methods: ["interac"] };
    const ke = { countryCode: "KE", currency: "KES", methods: ["mpesa"] };
    const de = { countryCode: "DE", currency: "EUR", methods: ["open_banking"] };
    const fr = { countryCode: "FR", currency: "EUR", methods: ["open_banking"] };
    expect(startPayOption([ca, ke], "ke")).toBe(ke);
    expect(startPayOption([ca, ke], "BR")).toBeNull();
    expect(startPayOption([ca, ke], null)).toBeNull();
    expect(startPayOption([de, fr], "FR")).toBe(fr);
    expect(startPayOption([de, fr], "BR")).toBe(de);
    expect(startPayOption([ca], null)).toBe(ca);
    expect(startPayOption([], "CA")).toBeNull();
  });

  it("names where a currency is paid from", () => {
    const name = (code: string) => ({ KE: "Kenya", CA: "Canada" })[code];
    expect(payFromLabel("KES", name)).toBe("Kenya");
    expect(payFromLabel("EUR", name)).toBe("Europe");
    expect(payFromLabel("USDC", name)).toBe("Any country");
    expect(payFromLabel("GBP", name)).toBe("GB");
  });
});

describe("payment links — only what a method needs", () => {
  it("asks for an email only where the rail uses it", () => {
    expect(needsEmail("interac", "CAD")).toBe(true);
    expect(needsEmail("crypto", "USDC")).toBe(true);
    expect(needsEmail("mpesa", "KES")).toBe(false);
    expect(needsEmail("momo", "TZS")).toBe(false);
    expect(needsEmail("bank_transfer", "USDT")).toBe(false);
    expect(needsEmail("bank_transfer", "EUR")).toBe(true);
  });

  it("validates the payer for the chosen method", () => {
    expect(payerFormErrors({ method: "mpesa", currency: "KES", name: "Ada", email: "", phone: "0712 345 678" })).toEqual({});
    expect(payerFormErrors({ method: "mpesa", currency: "KES", name: "", email: "", phone: "0712" })).toEqual({
      name: "Enter your name.",
      phone: "Enter the phone number that will pay.",
    });
    expect(payerFormErrors({ method: "interac", currency: "CAD", name: "Ada", email: "ada@", phone: "" })).toEqual({
      email: "Enter a valid email address.",
    });
    expect(payerFormErrors({ method: "bank_transfer", currency: "USDT", name: "Ada", email: "", phone: "" })).toEqual({});
  });

  it("names the next step on the pay button", () => {
    expect(methodCta("interac")).toBe("Send Interac request");
    expect(methodCta("mpesa")).toBe("Send M-Pesa prompt");
    expect(methodCta("bank_transfer", "USDC")).toBe("Get wallet address");
    expect(methodCta("bank_transfer", "EUR")).toBe("Get bank details");
  });

  it("explains a failure and never blames or leaves the payer guessing", () => {
    expect(failureView("mpesa", "wrong_pin").title).toBe("The PIN wasn’t accepted");
    expect(failureView("mpesa", "insufficient_funds").title).toBe("Not enough M-Pesa balance");
    expect(failureView("momo", "cancelled").text).toBe("Nothing was taken from your mobile money.");
    expect(failureView("interac", "declined").cta).toBe("Send a new request");
    expect(failureView("open_banking", null)).toEqual({
      title: "Payment didn’t go through",
      text: "It was declined or cancelled. You haven’t been charged.",
      cta: "Try again",
    });
    expect(normalizePublicPayment({ id: "plp_1", method: "mpesa", status: "failed", failure_reason: "wrong_pin" })?.failureReason).toBe("wrong_pin");
    expect(normalizePublicPayment({ id: "plp_1", method: "mpesa", status: "failed", failure_reason: "made_up" })?.failureReason).toBeNull();
    expect(normalizePublicPayment({ id: "plp_1", method: "mpesa", status: "pending", failure_reason: "wrong_pin" })?.failureReason).toBeNull();
  });
});

describe("payment links — creating and sharing", () => {
  it("turns an expiry choice into a timestamp", () => {
    const now = new Date("2026-12-27T10:00:00Z");
    expect(expiryIso("never", now)).toBeNull();
    expect(expiryIso("24h", now)).toBe("2026-12-28T10:00:00.000Z");
    expect(expiryIso("7d", now)).toBe("2027-01-03T10:00:00.000Z");
  });

  it("shares the title and the link, nothing else", () => {
    const link = { title: "Workshop seat", url: "https://app.mboka.co/pay/pl_x" };
    expect(shareText(link)).toBe("Workshop seat: https://app.mboka.co/pay/pl_x");
    expect(whatsappHref(link)).toBe(`https://wa.me/?text=${encodeURIComponent(shareText(link))}`);
  });
});

describe("payment links — mobile money from other African countries", () => {
  it("offers the rail only for a USDT account on Polygon", () => {
    expect(methodsForAccount({ currency: "USDT", network: "Polygon" })).toEqual(["bank_transfer", "momo_collect", "bank_collect"]);
    expect(methodLabel("bank_collect")).toBe("Bank transfer");
    expect(methodCta("bank_collect")).toBe("Get bank details");
    expect(collectDetailErrors({ method: "bank_collect", network: "", name: "Amina Yusuf", email: "a@example.com", phone: "0772123456" })).toEqual({ network: "Choose your bank." });
    expect(methodsForAccount({ currency: "USDT", network: "Base" })).toEqual(["bank_transfer"]);
    expect(methodsForAccount({ currency: "USDT" })).toEqual(["bank_transfer"]);
    expect(methodsForAccount({ currency: "USDC", network: "Polygon" })).toEqual(["crypto", "bank_transfer"]);
    expect(methodLabel("momo_collect")).toBe("Mobile money");
    expect(methodCta("momo_collect")).toBe("Send payment prompt");
    expect(needsEmail("momo_collect")).toBe(true);
  });

  it("checks the payer's details and ID before the round trip", () => {
    expect(collectDetailErrors({ network: "n1", name: "Amina Yusuf", email: "a@example.com", phone: "0772123456" })).toEqual({});
    expect(collectDetailErrors({ network: "", name: "Amina", email: "a@", phone: "07" })).toEqual({
      network: "Choose your mobile money network.",
      name: "Enter your first and last name.",
      email: "Enter a valid email address.",
      phone: "Enter the mobile money number that will pay.",
    });
    const now = new Date("2026-12-27T00:00:00Z");
    const ok = { dob: "1991-03-14", idType: "passport", idNumber: "A1234567", address: "1 Main Street", additionalId: "" };
    expect(collectIdentityErrors(ok, null, now)).toEqual({});
    expect(collectIdentityErrors({ ...ok, dob: "2010-01-01" }, null, now).dob).toBe("You need to be 18 or older to pay this way.");
    expect(collectIdentityErrors({ ...ok, dob: "" }, null, now).dob).toBe("Enter your date of birth.");
    expect(collectIdentityErrors(ok, "bvn", now).additionalId).toBe("Enter your BVN.");
  });

  it("fails closed on malformed network lists", () => {
    expect(
      normalizeCollectNetworks({ currency: "ugx", networks: [{ id: "n1", name: "MTN", min_amount: "500.00" }, { id: "", name: "x" }, "nope"], needs_additional_id: null }),
    ).toEqual({ currency: "UGX", networks: [{ id: "n1", name: "MTN", minAmount: "500.00", maxAmount: null }], needsAdditionalId: null });
    expect(normalizeCollectNetworks({ networks: [] })).toBeNull();
    expect(normalizeCollectNetworks(null)).toBeNull();
  });
});
