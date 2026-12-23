import { describe, expect, it } from "vitest";
import {
  accountBoxError,
  defaultSendSource,
  destinationLimits,
  extraFieldError,
  invalidExtraField,
  payoutAccountCopy,
  payoutQuoteAmount,
  payoutRailArrival,
  payoutRailSources,
  recipientDetails,
  recipientExtraFields,
  sourceConverts,
  walletAccountError,
  type SendDestination,
  type SendOptions,
} from "./unifiedSends";

const bankField = { type: "account_number", label: "Account number", pattern: null, example: null };
const walletField = { type: "wallet_identifier", label: "Email or mobile number", pattern: null, example: "name@example.com" };

const ID_FIELDS = ["identification_type", "identification_number", "identification_issuing_country"];

const cnyWire: SendDestination = {
  id: "dst_cn_bank_wire", method: "bank", country: "CN", currency: "CNY", network: null,
  name: "China bank transfer", logo_url: null, account_field: bankField,
  limits: { min: "420.00", max: "35593243.00", currency: "CNY" }, status: "live",
  source_account_ids: ["cny1"],
  required_fields: ["swift_bic", "account_number", "bank_name", "country", "account_holder_name", ...ID_FIELDS],
};
const alipay: SendDestination = {
  ...cnyWire, id: "dst_cn_bank_alipay", name: "Alipay", account_field: walletField,
  limits: null, required_fields: ["country", "account_holder_name", ...ID_FIELDS],
};
const cnySwift: SendDestination = {
  ...cnyWire, id: "dst_cny_bank_swift", country: null, name: "SWIFT", limits: null,
  required_fields: ["swift_bic", "bank_name", "country", "account_holder_name", ...ID_FIELDS, "iban|account_number"],
};
const fps: SendDestination = {
  ...cnyWire, id: "dst_gb_bank_fps", country: "GB", currency: "GBP", name: "Faster Payments", limits: null,
  source_account_ids: ["gbp1"],
  required_fields: ["sort_code", "account_number", "bank_name", "country", "account_holder_name"],
};
const zelle: SendDestination = {
  ...alipay, id: "dst_us_bank_zelle", country: "US", currency: "USD", name: "Zelle",
  source_account_ids: ["usd1"], required_fields: ["country", "account_holder_name"],
};

const usd = { account_id: "usd1", label: "USD Balance", currency: "USD", network: null, available: "5000.00" };
const cny = { account_id: "cny1", label: "CNY Balance", currency: "CNY", network: null, available: "0.00" };
const eur = { account_id: "eur1", label: "EUR Balance", currency: "EUR", network: null, available: null };
const usdc = { account_id: "w1", label: "USDC · Base", currency: "USDC", network: "base", available: "10.00" };
const OPTIONS: SendOptions = {
  methods: [],
  destinations: [cnyWire, alipay, cnySwift, fps, zelle],
  sources: [usdc, usd, cny, eur],
};

describe("China recipient fields", () => {
  it("asks for the ID type, number and issuing country, with a type picker", () => {
    const fields = recipientExtraFields(cnyWire);
    expect(fields.map((f) => f.key)).toEqual([
      "swift_bic", "bank_name", ...ID_FIELDS,
    ]);
    const type = fields.find((f) => f.key === "identification_type");
    expect(type?.label).toBe("Recipient ID type");
    expect(type?.options?.map((o) => o.value)).toEqual(["L", "P", "N", "D", "T"]);
    expect(type?.options?.[0].label).toMatch(/business licence/i);
    expect(fields.find((f) => f.key === "identification_number")?.secret).toBe(true);
    expect(fields.find((f) => f.key === "identification_issuing_country")?.label).toMatch(/issuing country/i);
  });

  it("puts ID guidance in hints, not only in placeholders", () => {
    const fields = recipientExtraFields(cnyWire);
    expect(fields.find((f) => f.key === "identification_number")?.hint).toMatch(/as printed/i);
    expect(fields.find((f) => f.key === "identification_issuing_country")?.hint).toMatch(/issued/i);
  });

  it("picks the ID issuing country from a list of countries", () => {
    const country = recipientExtraFields(cnyWire).find((f) => f.key === "identification_issuing_country");
    expect(country?.label).toBe("ID issuing country");
    expect(country?.options?.find((o) => o.value === "CN")?.label).toBe("China");
  });

  it("gives the sort code an example placeholder and its rule as a hint", () => {
    const sort = recipientExtraFields(fps).find((f) => f.key === "sort_code");
    expect(sort?.placeholder).toBe("12-34-56");
    expect(sort?.hint).toBe("6 digits");
  });

  it("asks a wallet rail for no bank fields", () => {
    expect(recipientExtraFields(alipay).map((f) => f.key)).toEqual(ID_FIELDS);
    expect(recipientExtraFields(zelle)).toEqual([]);
  });

  it("asks Faster Payments for the sort code first", () => {
    const fields = recipientExtraFields(fps);
    expect(fields[0]).toMatchObject({ key: "sort_code", label: "Sort code", lead: true });
  });

  it("validates sort codes and ID details", () => {
    expect(extraFieldError("sort_code", "12-34-56")).toBeNull();
    expect(extraFieldError("sort_code", "12 34 5")).toMatch(/6 digits/);
    expect(extraFieldError("identification_type", "l")).toBeNull();
    expect(extraFieldError("identification_type", "X")).toMatch(/ID type/);
    expect(extraFieldError("identification_issuing_country", "cn")).toBeNull();
    expect(extraFieldError("identification_issuing_country", "China")).toMatch(/2-letter/);
    expect(extraFieldError("identification_number", "91440300MA5D")).toBeNull();
    expect(extraFieldError("identification_number", "12")).toMatch(/ID number/);
    expect(extraFieldError("identification_number", "AB 12<script>")).toMatch(/ID number/);
    expect(invalidExtraField(recipientExtraFields(fps), { sort_code: "1234" })?.field.key).toBe("sort_code");
  });

  it("checks a UK account number typed for Faster Payments", () => {
    const fields = recipientExtraFields(fps);
    expect(accountBoxError(fields, "12345678")).toBeNull();
    expect(accountBoxError(fields, "1234567")).toMatch(/8 digits/);
  });

  it("sends a business licence as a business recipient, normalised", () => {
    const fields = recipientExtraFields(cnyWire);
    const details = recipientDetails(fields, {
      swift_bic: "ICBKCNBJ",
      bank_name: "ICBC",
      identification_type: "l",
      identification_number: " 91440300MA5DXXXX1X ",
      identification_issuing_country: "cn",
    });
    expect(details).toEqual({
      swift_bic: "ICBKCNBJ",
      bank_name: "ICBC",
      identification_type: "L",
      identification_number: "91440300MA5DXXXX1X",
      identification_issuing_country: "CN",
      beneficiary_type: "business",
    });
    const person = recipientDetails(fields, { identification_type: "P", identification_number: "E1234567" });
    expect(person).not.toHaveProperty("beneficiary_type");
    expect(recipientDetails(recipientExtraFields(fps), { sort_code: "12-34-56" })).toEqual({ sort_code: "123456" });
  });
});

describe("wallet account box", () => {
  it("uses the wallet's own label and hint", () => {
    expect(payoutAccountCopy(alipay)).toEqual({
      label: "Alipay email or mobile number",
      placeholder: "name@example.com or +86…",
      hint: "Use the email or mobile number on the recipient’s Alipay account. Mobile numbers need the country code.",
    });
    expect(payoutAccountCopy(zelle)?.placeholder).toBe("name@example.com or +1…");
    expect(payoutAccountCopy(cnyWire)).toBeNull();
  });

  it("accepts an email or an international phone number", () => {
    expect(walletAccountError(alipay, "")).toBeNull();
    expect(walletAccountError(alipay, "li.wei@example.com")).toBeNull();
    expect(walletAccountError(alipay, "+86 138 0013 8000")).toBeNull();
    expect(walletAccountError(alipay, "13800138000")).toMatch(/country code/);
    expect(walletAccountError(alipay, "li.wei@example")).toMatch(/email/);
    expect(walletAccountError(zelle, "+12025550123")).toBeNull();
    expect(walletAccountError(zelle, "+8613800138000")).toMatch(/US number/);
    expect(walletAccountError(cnyWire, "anything")).toBeNull();
  });
});

describe("paying a CNY rail", () => {
  it("offers the CNY balance first, then other fiat balances to convert from", () => {
    expect(payoutRailSources(OPTIONS, cnyWire).map((s) => s.account_id)).toEqual(["cny1", "usd1", "eur1"]);
    expect(payoutRailSources(OPTIONS, null)).toEqual([]);
    expect(sourceConverts(cnyWire, usd)).toBe(true);
    expect(sourceConverts(cnyWire, cny)).toBe(false);
  });

  it("defaults to the funded USD balance when the CNY balance is empty", () => {
    expect(defaultSendSource(payoutRailSources(OPTIONS, cnyWire), null)?.account_id).toBe("usd1");
  });

  it("quotes the amount in whichever currency was typed", () => {
    const base = { usdAmount: "100.00", payCurrency: "CNY" };
    expect(payoutQuoteAmount({ ...base, typedAmount: "700", typedCurrency: "CNY", sourceCurrency: "USD" })).toEqual({
      amount: "700", currency: "CNY",
    });
    expect(payoutQuoteAmount({ ...base, typedAmount: "100", typedCurrency: "USD", sourceCurrency: "USD" })).toEqual({
      amount: "100.00", currency: "USD",
    });
    // Typed in USD while paying from the CNY balance: there is no USD leg to price it.
    expect(payoutQuoteAmount({ ...base, typedAmount: "100", typedCurrency: "USD", sourceCurrency: "CNY" })).toBeNull();
    expect(
      payoutQuoteAmount({ usdAmount: "50.00", payCurrency: "USD", typedAmount: "50", typedCurrency: "USD", sourceCurrency: "USD" }),
    ).toEqual({ amount: "50.00", currency: "USD" });
  });

  it("reads the rail's limits and timing", () => {
    expect(destinationLimits(cnyWire)).toEqual({ min: 420, max: 35593243, currency: "CNY" });
    expect(destinationLimits(alipay)).toBeNull();
    expect(payoutRailArrival(alipay)).toBe("Usually arrives the same day");
    expect(payoutRailArrival(cnyWire)).toBe("Usually arrives in 1–3 business days");
    expect(payoutRailArrival(cnySwift)).toBe("Usually arrives in 1–3 business days");
    expect(payoutRailArrival(fps)).toBeNull();
  });
});
