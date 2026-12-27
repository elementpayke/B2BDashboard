import { describe, expect, it } from "vitest";
import type { PayOption } from "@/lib/services/paymentLinks";
import { amountError, detailErrors, detailNeeds, networkLogo, payChoices, sameMoney, type PayChoice } from "./payChoices";

const opt = (countryCode: string | null, currency: string, methods: string[]): PayOption => ({ countryCode, currency, methods });
const net = (id: string, name: string) => ({ id, name, minAmount: null, maxAmount: null });
const labels = (choices: PayChoice[]) => choices.map((c) => c.label);

describe("payChoices — the named ways to pay", () => {
  it("shows one M-Pesa row in Kenya, whichever rail carries it", () => {
    const both = payChoices(opt("KE", "KES", ["momo", "mpesa", "bank_transfer"]), null, null);
    expect(labels(both)).toEqual(["M-Pesa", "Bank transfer"]);
    expect(both[0]).toMatchObject({ method: "mpesa", speed: "Instant", logo: "/brand/methods/mpesa.png" });
    const momoOnly = payChoices(opt("KE", "KES", ["momo"]), null, null);
    expect(momoOnly).toEqual([expect.objectContaining({ method: "momo", label: "M-Pesa" })]);
    expect(momoOnly[0]!.channel).toBeUndefined();
  });

  it("lists Tanzania's networks, each with the channel it is sent on", () => {
    const tz = payChoices(opt("TZ", "TZS", ["momo"]), null, null);
    expect(tz.map((c) => [c.label, c.channel])).toEqual([
      ["Airtel Money", "TZ-AIRTEL-C2B"],
      ["Tigo Pesa", "TZ-TIGO-C2B"],
      ["Halopesa", "TZ-HALOTEL-C2B"],
    ]);
    expect(new Set(tz.map((c) => c.key)).size).toBe(3);
  });

  it("names each collection network, and offers a bank only when the country has one", () => {
    const ug = opt("UG", "UGX", ["momo_collect", "bank_collect"]);
    const loaded = payChoices(ug, [net("net_mtn", "MTN Mobile Money"), net("net_airtel", "Airtel Money")], true);
    expect(loaded.map((c) => [c.label, c.method, c.networkId, c.speed])).toEqual([
      ["MTN Mobile Money", "momo_collect", "net_mtn", "Instant"],
      ["Airtel Money", "momo_collect", "net_airtel", "Instant"],
      ["Bank transfer", "bank_collect", undefined, "1 to 2 days"],
    ]);
    expect(payChoices(ug, null, null)).toEqual([]);
    expect(labels(payChoices(ug, [net("net_mtn", "MTN Mobile Money")], false))).toEqual(["MTN Mobile Money"]);
    expect(payChoices(ug, [], false)).toEqual([]);
  });

  it("says how long each way takes", () => {
    const speed = (o: PayOption) => payChoices(o, null, null).map((c) => `${c.label}: ${c.speed}`);
    expect(speed(opt("CA", "CAD", ["interac", "bank_transfer"]))).toEqual(["Interac e-Transfer: Minutes", "Bank transfer: 1 to 2 days"]);
    expect(speed(opt("DE", "EUR", ["open_banking"]))).toEqual(["Pay by bank: Instant"]);
    expect(speed(opt(null, "USDC", ["crypto", "bank_transfer"]))).toEqual(["Crypto checkout: Minutes", "Wallet transfer: Minutes"]);
  });

  it("finds a logo for the networks we have marks for", () => {
    expect(networkLogo("MTN Mobile Money")).toBe("/brand/mobile/mtn.svg");
    expect(networkLogo("Airtel Money")).toBe("/brand/mobile/airtel.svg");
    expect(networkLogo("Orange Money")).toBe("/brand/mobile/orange.svg");
    expect(networkLogo("Vodacom M-Pesa")).toBe("/brand/mobile/mpesa.svg");
    expect(networkLogo("Wave")).toBeNull();
  });
});

describe("detailNeeds — only what a method needs", () => {
  const choice = (method: string): PayChoice => ({ key: method, method, label: method, hint: "", speed: "", logo: null });
  it("asks for the least each way to pay can work with", () => {
    expect(detailNeeds(choice("mpesa"), "KES")).toEqual({ phone: true, email: false, bank: false, fullName: false });
    expect(detailNeeds(choice("momo"), "TZS")).toEqual({ phone: true, email: false, bank: false, fullName: false });
    expect(detailNeeds(choice("interac"), "CAD")).toEqual({ phone: false, email: true, bank: false, fullName: false });
    expect(detailNeeds(choice("bank_transfer"), "USD")).toEqual({ phone: false, email: true, bank: false, fullName: false });
    expect(detailNeeds(choice("bank_transfer"), "USDT")).toEqual({ phone: false, email: false, bank: false, fullName: false });
    expect(detailNeeds(choice("momo_collect"), "UGX")).toEqual({ phone: true, email: true, bank: false, fullName: true });
    expect(detailNeeds(choice("bank_collect"), "UGX")).toEqual({ phone: true, email: true, bank: true, fullName: true });
  });
});

describe("detailErrors — checked before anything is sent", () => {
  const momo = { phone: true, email: false, bank: false, fullName: false };
  const collect = { phone: true, email: true, bank: false, fullName: true };
  const good = { name: "Amina Yusuf", email: "amina@example.com", phone: "+256772123456", bank: "" };

  it("passes complete details", () => {
    expect(detailErrors({ needs: collect, dialCode: "256", ...good })).toEqual({});
    expect(detailErrors({ needs: momo, dialCode: "254", name: "Amina", email: "", phone: "+254712345678", bank: "" })).toEqual({});
  });

  it("asks for a missing number, and explains a wrong one", () => {
    expect(detailErrors({ needs: momo, dialCode: "254", ...good, phone: "" }).phone).toBe("Enter the number that will pay.");
    expect(detailErrors({ needs: momo, dialCode: "254", ...good, phone: "+25471234567" }).phone).toMatch(/Too short/);
    expect(detailErrors({ needs: momo, dialCode: "254", ...good, phone: "+2547123456789" }).phone).toMatch(/Too long/);
    expect(detailErrors({ needs: momo, dialCode: "254", ...good, phone: "+256772123456" }).phone).toMatch(/isn’t a \+254 number/);
    expect(detailErrors({ needs: { ...collect, bank: true }, dialCode: "256", ...good, phone: "", bank: "b" }).phone).toBe("Enter your phone number.");
    // No rules for the country: fall back to the length any phone number has.
    expect(detailErrors({ needs: momo, ...good, phone: "12345" }).phone).toBe("Check the number.");
    expect(detailErrors({ needs: momo, ...good, phone: "+12025550123" }).phone).toBeUndefined();
  });

  it("wants a first and last name only where an ID check follows", () => {
    expect(detailErrors({ needs: collect, dialCode: "256", ...good, name: "Amina" }).name).toBe("Enter your first and last name.");
    expect(detailErrors({ needs: momo, dialCode: "256", ...good, name: "Amina" }).name).toBeUndefined();
    expect(detailErrors({ needs: momo, dialCode: "256", ...good, name: "  " }).name).toBe("Enter your name.");
  });

  it("checks the email and the bank only when they are asked for", () => {
    expect(detailErrors({ needs: collect, dialCode: "256", ...good, email: "amina@" }).email).toBe("Enter a valid email address.");
    // Not needed for mobile money, but a typed address has to be one a receipt can reach.
    expect(detailErrors({ needs: momo, dialCode: "256", ...good, email: "nope" }).email).toBe("Enter a valid email address.");
    expect(detailErrors({ needs: momo, dialCode: "256", ...good, email: "  " }).email).toBeUndefined();
    expect(detailErrors({ needs: { ...collect, bank: true }, dialCode: "256", ...good }).bank).toBe("Choose your bank.");
    expect(detailErrors({ needs: collect, dialCode: "256", ...good }).bank).toBeUndefined();
  });
});

describe("amountError and sameMoney", () => {
  const limits = { min: "500.00", max: "150000.00", currency: "KES" };
  it("accepts amounts as people type them and holds the limits", () => {
    expect(amountError("1,250.5", limits)).toBeNull();
    expect(amountError("500", limits)).toBeNull();
    expect(amountError("150000.00", limits)).toBeNull();
    expect(amountError("", limits)).toBe("Enter an amount like 25.00.");
    expect(amountError("0", limits)).toBe("Enter an amount like 25.00.");
    expect(amountError("12.345", limits)).toBe("Enter an amount like 25.00.");
    expect(amountError("-5", limits)).toBe("Enter an amount like 25.00.");
    expect(amountError("499.99", limits)).toBe("The least you can pay is 500.00 KES.");
    expect(amountError("150000.01", limits)).toBe("The most you can pay is 150,000.00 KES.");
    expect(amountError("5", { min: null, max: null, currency: "USD" })).toBeNull();
  });

  it("compares money by value, not by how it is written", () => {
    expect(sameMoney("3250.00", "3250")).toBe(true);
    expect(sameMoney("3250.00", "3250.01")).toBe(false);
    expect(sameMoney(null, "1")).toBe(false);
    expect(sameMoney("abc", "abc")).toBe(false);
  });
});
