import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EUR_BANK_COUNTRIES,
  linkAccountChoices,
  linkAccounts,
  linkFormErrors,
  linkLimits,
  linkStatusView,
  methodLabel,
  normalizeAmountInput,
  normalizePublicLink,
  normalizePublicPayment,
  payerErrors,
  paymentStatusView,
  publicPayApi,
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
    expect(methodLabel("crypto")).toBe("Pay with USDC");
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
