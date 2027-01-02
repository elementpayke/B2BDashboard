import { describe, expect, it } from "vitest";
import {
  assertSufficientBalance,
  convertAmountWithRates,
  currentBalanceFromAccount,
  describeDisplayTotalSub,
  displayCurrencyOptionsFromCatalog,
  formatAccountBalance,
  formatCurrencyBalanceLines,
  formatHomeTotalBalance,
  formatHeroTotalLabel,
  formatSummedBalance,
  formatUsdEquivalentSub,
  insufficientBalanceMessage,
  parseBalanceNumber,
  pendingBalanceFromAccount,
  resolveDisplayCurrency,
  sumAvailableBalances,
  sumBalancesByCurrency,
  totalBalanceInDisplayCurrency,
} from "@/lib/services/balances";
import type { SupportedCatalogData } from "@/lib/services/catalog";
import { mergeExchangeRates } from "@/lib/services/dashboard";

describe("formatAccountBalance", () => {
  it("prefers available and formats", () => {
    expect(
      formatAccountBalance({ available: "337.54", current: "400", currency: "USDC" }),
    ).toBe("337.54");
  });

  it("returns em dash when missing", () => {
    expect(formatAccountBalance(null)).toBe("—");
    expect(formatAccountBalance({})).toBe("—");
  });
});

describe("pendingBalanceFromAccount", () => {
  it("returns the booked amount above the available balance", () => {
    expect(
      pendingBalanceFromAccount({
        available: "1,200.25",
        current: "1,500.50",
        currency: "USD",
      }),
    ).toEqual({ available: "300.25", current: "300.25", currency: "USD" });
  });

  it("does not infer pending money when either partner value is missing", () => {
    expect(pendingBalanceFromAccount({ current: "500", currency: "USD" })).toBeNull();
    expect(pendingBalanceFromAccount({ available: "500", currency: "USD" })).toBeNull();
  });

  it("returns zero when no booked money is pending", () => {
    expect(
      pendingBalanceFromAccount({ available: "500", current: "500", currency: "USD" }),
    ).toEqual({ available: "0", current: "0", currency: "USD" });
    expect(
      pendingBalanceFromAccount({ available: "600", current: "500", currency: "USD" }),
    ).toEqual({ available: "0", current: "0", currency: "USD" });
  });
});

describe("currentBalanceFromAccount", () => {
  it("uses booked current balance for the headline total", () => {
    expect(
      currentBalanceFromAccount({ available: "500", current: "650", currency: "USD" }),
    ).toEqual({ available: "650", current: "650", currency: "USD" });
  });

  it("falls back to available when the partner omits current", () => {
    expect(currentBalanceFromAccount({ available: "500", currency: "USD" })).toEqual({
      available: "500",
      current: "500",
      currency: "USD",
    });
  });
});

describe("assertSufficientBalance", () => {
  it("throws when amount exceeds available", () => {
    expect(() =>
      assertSufficientBalance({
        amount: "400",
        balance: { available: "337.54", currency: "USDC" },
        currency: "USDC",
      }),
    ).toThrow(/Insufficient USDC/);
  });

  it("allows when under available", () => {
    expect(() =>
      assertSufficientBalance({
        amount: "100",
        balance: { available: "337.54", currency: "USDC" },
        currency: "USDC",
      }),
    ).not.toThrow();
  });

  it("skips when balance unknown", () => {
    expect(() =>
      assertSufficientBalance({
        amount: "999999",
        balance: null,
        currency: "USDC",
      }),
    ).not.toThrow();
  });
});

describe("insufficientBalanceMessage", () => {
  it("returns the message instead of throwing when amount exceeds available", () => {
    expect(
      insufficientBalanceMessage({
        amount: "400",
        balance: { available: "337.54", currency: "USDC" },
        currency: "USDC",
      }),
    ).toMatch(/Insufficient USDC balance\. Available 337\.54; you entered 400\./);
  });

  it("returns null when under available or balance/amount unknown", () => {
    expect(
      insufficientBalanceMessage({
        amount: "100",
        balance: { available: "337.54", currency: "USDC" },
        currency: "USDC",
      }),
    ).toBeNull();
    expect(
      insufficientBalanceMessage({ amount: "999999", balance: null, currency: "USDC" }),
    ).toBeNull();
    expect(
      insufficientBalanceMessage({
        amount: "",
        balance: { available: "337.54", currency: "USDC" },
        currency: "USDC",
      }),
    ).toBeNull();
  });

  // The fee is charged on top, so the balance has to cover amount + fee.
  it("flags the boundary where the amount fits but the amount plus fee does not", () => {
    const balance = { available: "7000.00", currency: "USDT" };
    expect(
      insufficientBalanceMessage({ amount: "7000", balance, currency: "USDT" }),
    ).toBeNull();
    expect(
      insufficientBalanceMessage({ amount: "7000", balance, currency: "USDT", fee: "17.50" }),
    ).toMatch(
      /Insufficient USDT balance\. Available 7,000\.00; you entered 7,000 plus a 17\.5 fee\./,
    );
  });

  it("stays silent when the balance covers amount plus fee exactly", () => {
    expect(
      insufficientBalanceMessage({
        amount: "7000",
        balance: { available: "7017.50", currency: "USDT" },
        currency: "USDT",
        fee: "17.50",
      }),
    ).toBeNull();
  });

  it("omits the fee clause and the fee itself when none has been quoted", () => {
    const balance = { available: "337.54", currency: "USDC" };
    for (const fee of [null, undefined, "", "0", 0]) {
      const message = insufficientBalanceMessage({
        amount: "400",
        balance,
        currency: "USDC",
        fee,
      });
      expect(message).toMatch(/you entered 400\.$/);
    }
  });

  it("does not accumulate binary noise at the cent boundary", () => {
    expect(
      insufficientBalanceMessage({
        amount: "0.1",
        balance: { available: "0.3", currency: "USDC" },
        currency: "USDC",
        fee: "0.2",
      }),
    ).toBeNull();
  });
});

describe("sumAvailableBalances", () => {
  it("sums known balances only", () => {
    expect(
      sumAvailableBalances([
        { available: "100" },
        { available: "37.54" },
        null,
      ]),
    ).toBeCloseTo(137.54);
    expect(formatSummedBalance([{ available: "100" }, { available: "37.5" }])).toBe(
      "137.50",
    );
    expect(parseBalanceNumber({ available: "10.5" })).toBe(10.5);
  });
});

describe("sumBalancesByCurrency / formatHomeTotalBalance", () => {
  it("collapses same-currency rails and never FX-sums unlike codes", () => {
    const items = [
      { currency: "USDC", balance: { available: "300" } },
      { currency: "USDC", balance: { available: "38.79" } },
      { currency: "EUR", balance: { available: "810.20" } },
      { currency: "USD", balance: { available: "10" } },
      { currency: "GBP", balance: null },
    ];
    expect(sumBalancesByCurrency(items)).toEqual([
      { currency: "EUR", total: 810.2, label: "810.20" },
      { currency: "USDC", total: 338.79, label: "338.79" },
      { currency: "USD", total: 10, label: "10.00" },
    ]);
    expect(formatCurrencyBalanceLines(items)).toEqual([
      "810.20 EUR",
      "338.79 USDC",
      "10.00 USD",
    ]);
    expect(formatHomeTotalBalance(items)).toBe("810.20 EUR · 338.79 USDC · 10.00 USD");
  });

  it("returns em dash / empty when nothing known", () => {
    expect(formatHomeTotalBalance([])).toBe("—");
    expect(formatHomeTotalBalance([{ currency: "EUR", balance: null }])).toBe("—");
    expect(formatCurrencyBalanceLines([])).toEqual([]);
  });

  it("formats a single-currency total with the code", () => {
    expect(
      formatHomeTotalBalance([
        { currency: "USDC", balance: { available: "100" } },
        { currency: "USDC", balance: { available: "37.5" } },
      ]),
    ).toBe("137.50 USDC");
  });
});

describe("displayCurrencyOptionsFromCatalog / resolveDisplayCurrency", () => {
  const catalog: SupportedCatalogData = {
    onramp: {
      countries: {
        KE: {
          country_code: "KE",
          country_name: "Kenya",
          currency: "KES",
          enabled: true,
          payment_methods: {},
        },
        GH: {
          country_code: "GH",
          country_name: "Ghana",
          currency: "GHS",
          enabled: true,
          payment_methods: {},
        },
      },
    },
    offramp: {
      countries: {
        NG: {
          country_code: "NG",
          country_name: "Nigeria",
          currency: "NGN",
          enabled: true,
          payment_methods: {},
        },
        TZ: {
          country_code: "TZ",
          country_name: "Tanzania",
          currency: "TZS",
          enabled: false,
          payment_methods: {},
        },
      },
    },
    international_bank: {
      currencies: {
        USD: {
          currency: "USD",
          label: "US Dollar",
          onramp: true,
          offramp: false,
          payment_methods: {},
        },
        EUR: {
          currency: "EUR",
          label: "Euro",
          onramp: true,
          offramp: true,
          payment_methods: {},
        },
        GBP: {
          currency: "GBP",
          label: "Pound Sterling",
          onramp: false,
          offramp: false,
          payment_methods: {},
        },
      },
    },
  };

  const fx = {
    base: "USD",
    rates: { KES: 131.81, NGN: 1347.92, GHS: 12.93, MWK: 1737 },
  };

  it("lists enabled catalog countries and intl bank currencies, not rate-only dummies", () => {
    expect(displayCurrencyOptionsFromCatalog(catalog, fx)).toEqual([
      "USD",
      "KES",
      "NGN",
      "GHS",
      "USDC",
    ]);
  });

  it("drops catalog codes that have no FX quote yet", () => {
    const options = displayCurrencyOptionsFromCatalog(catalog, fx);
    expect(options).not.toContain("EUR");
    expect(options).not.toContain("GBP");
    expect(options).not.toContain("TZS");
    expect(options).not.toContain("MWK");
  });

  it("falls back to USD/USDC when the catalog is missing", () => {
    expect(displayCurrencyOptionsFromCatalog(null, fx)).toEqual(["USD", "USDC"]);
  });

  it("includes EUR when both the catalog and FX quote it", () => {
    expect(
      displayCurrencyOptionsFromCatalog(catalog, {
        base: "USD",
        rates: { KES: 130, EUR: 0.92 },
      }),
    ).toEqual(["USD", "EUR", "KES", "USDC"]);
  });

  it("clamps an unsupported stored preference to USD", () => {
    expect(resolveDisplayCurrency("EUR", ["USD", "KES", "USDC"])).toBe("USD");
    expect(resolveDisplayCurrency("KES", ["USD", "KES", "USDC"])).toBe("KES");
  });
});

describe("convertAmountWithRates / totalBalanceInDisplayCurrency", () => {
  const fx = {
    base: "USD",
    rates: { KES: 130, NGN: 1600, TZS: 2500 },
  };

  it("converts via USD base and keeps same-currency 1:1 without rates", () => {
    expect(convertAmountWithRates(10, "USD", "KES", fx)).toBeCloseTo(1300);
    expect(convertAmountWithRates(260, "KES", "USD", fx)).toBeCloseTo(2);
    expect(convertAmountWithRates(100, "EUR", "EUR", null)).toBe(100);
    expect(convertAmountWithRates(100, "EUR", "USD", fx)).toBeNull();
    expect(convertAmountWithRates(100, "USDC", "USD", fx)).toBe(100);
    expect(convertAmountWithRates(100, "USDC", "KES", fx)).toBeCloseTo(13000);
    expect(convertAmountWithRates(50, "USDT", "USD", null)).toBe(50);
  });

  it("sums convertible balances into one display currency and lists gaps", () => {
    const items = [
      { currency: "USD", balance: { available: "10" } },
      { currency: "KES", balance: { available: "1300" } },
      { currency: "EUR", balance: { available: "810.20" } },
      { currency: "USDC", balance: { available: "338.79" } },
    ];
    const usd = totalBalanceInDisplayCurrency(items, "USD", fx);
    expect(usd.total).toBeCloseTo(358.79);
    expect(usd.label).toBe("358.79 USD");
    expect(usd.included).toEqual(["KES", "USDC", "USD"]);
    expect(usd.excluded).toEqual(["EUR"]);
    expect(formatUsdEquivalentSub(usd.total)).toBe("≈ $358.79 USD");
    expect(formatHeroTotalLabel(usd.total, "USD")).toBe("≈ $358.79");

    const kes = totalBalanceInDisplayCurrency(items, "KES", fx);
    expect(kes.total).toBeCloseTo(46642.7);
    expect(kes.label).toBe("46,642.70 KES");
    expect(kes.excluded).toEqual(["EUR"]);
    expect(formatHeroTotalLabel(kes.total, "KES")).toBe("≈ KES 46,642.70");
    expect(formatHeroTotalLabel(null, "KES")).toBe("—");
  });

  it("returns em dash when nothing converts", () => {
    const result = totalBalanceInDisplayCurrency(
      [{ currency: "EUR", balance: { available: "10" } }],
      "USD",
      fx,
    );
    expect(result).toEqual({
      total: null,
      label: "—",
      included: [],
      excluded: ["EUR"],
    });
    expect(
      describeDisplayTotalSub(result, {
        balanceView: "all",
        displayCurrency: "USD",
      }),
    ).toBe("No FX rate for EUR → USD");
    expect(formatUsdEquivalentSub(null)).toBeNull();
  });

  it("H-05: includes CAD, AED, DKK and EUR once the API sends their rates", () => {
    // Shapes as sent by Mboka: summary fx_rates and GET /v1/exchange-rates.
    const summaryFx = {
      base: "USD",
      rates: { KES: 130.5, NGN: 1650, GHS: 14.2, CAD: 1.39, AED: 3.67, DKK: 6.9, EUR: 0.92 },
    };
    const exchangeRates = {
      base: "USD",
      rates: { KES: 129, NGN: 1600, GHS: 15, UGX: 3800, TZS: 2600, ZAR: 18.5, MWK: 1750, CAD: 1.39, AED: 3.67, DKK: 6.9, EUR: 0.92 },
    };
    const merged = mergeExchangeRates(summaryFx, exchangeRates);
    const items = [
      { currency: "CAD", balance: { available: "139" } },
      { currency: "AED", balance: { available: "367" } },
      { currency: "DKK", balance: { available: "690" } },
      { currency: "EUR", balance: { available: "92" } },
      { currency: "USDC", balance: { available: "100" } },
    ];
    const usd = totalBalanceInDisplayCurrency(items, "USD", merged);
    expect(usd.excluded).toEqual([]);
    expect(usd.total).toBeCloseTo(500);
    expect(describeDisplayTotalSub(usd, { displayCurrency: "USD" })).toBe("Indicative FX → USD");

    // An older API without the account rates still says what it left out.
    const legacy = totalBalanceInDisplayCurrency(items, "USD", {
      base: "USD",
      rates: { KES: 130.5, NGN: 1650, GHS: 14.2 },
    });
    expect([...legacy.excluded].sort()).toEqual(["AED", "CAD", "DKK", "EUR"]);
  });

  it("describes indicative conversion when all included", () => {
    const result = totalBalanceInDisplayCurrency(
      [
        { currency: "USD", balance: { available: "10" } },
        { currency: "KES", balance: { available: "130" } },
      ],
      "USD",
      fx,
    );
    expect(
      describeDisplayTotalSub(result, {
        balanceView: "fiat",
        displayCurrency: "USD",
      }),
    ).toBe("Indicative FX → USD");
  });
});
