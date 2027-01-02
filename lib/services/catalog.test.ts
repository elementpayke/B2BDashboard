import { afterEach, describe, it, expect, vi } from "vitest";
import {
  catalogApi,
  isBankProvider,
  offRampCountriesFromCatalog,
  offRampProvidersForRail,
  onRampCountriesFromCatalog,
  onRampMinDeposit,
  onRampProvidersForRail,
  networkIdForProvider,
  providerNamesFromCatalog,
  supportedCurrenciesFromCatalog,
  type SupportedCatalogData,
} from "./catalog";

const CATALOG: SupportedCatalogData = {
  disclaimer: "Indicative catalog.",
  onramp: {
    countries: {
      KE: {
        country_code: "KE",
        country_name: "Kenya",
        currency: "KES",
        enabled: true,
        payment_methods: {
          mobile_money: {
            enabled: true,
            label: "Mobile Money",
            quote_type: "mobile_money",
            providers: [
              { code: "M PESA", name: "Mobile Wallet (M-PESA)", enabled: true, id: "yc-mpesa-on-id" },
            ],
          },
        },
      },
    },
  },
  offramp: {
    countries: {
      KE: {
        country_code: "KE",
        country_name: "Kenya",
        currency: "KES",
        enabled: true,
        payment_methods: {
          mobile_money: {
            enabled: true,
            label: "Mobile Money",
            quote_type: "mobile_money",
            providers: [
              { code: "M PESA", name: "Mobile Wallet (M-PESA)", enabled: true, id: "yc-mpesa-id" },
              { code: "AIRTEL", name: "Airtel Money", enabled: false, id: "yc-airtel-id" },
            ],
          },
          bank: {
            enabled: true,
            label: "Bank Transfer",
            quote_type: "bank",
            providers: [{ code: "KCB", name: "KCB Bank", enabled: true, id: "yc-kcb-id" }],
          },
        },
      },
      NG: {
        country_code: "NG",
        country_name: "Nigeria",
        currency: "NGN",
        enabled: false,
        payment_methods: {
          bank: {
            enabled: true,
            label: "Bank Transfer",
            quote_type: "bank",
            providers: [{ code: "GTB", name: "GTBank", enabled: true, id: "yc-gtb-id" }],
          },
        },
      },
    },
  },
  international_bank: {
    currencies: {
      EUR: {
        currency: "EUR",
        label: "Euro",
        onramp: true,
        offramp: true,
        payment_methods: {
          bank: {
            enabled: true,
            label: "SEPA Transfer",
            quote_type: "bank",
            providers: [{ code: "SEPA", name: "SEPA Transfer", enabled: true, id: "sepa-id" }],
          },
        },
      },
      USD: {
        currency: "USD",
        label: "US Dollar",
        onramp: true,
        offramp: false,
        payment_methods: {
          bank: {
            enabled: true,
            label: "Wire",
            quote_type: "bank",
            providers: [{ code: "WIRE", name: "US Wire", enabled: true, id: "wire-id" }],
          },
        },
      },
      GBP: {
        currency: "GBP",
        label: "Pound Sterling",
        onramp: false,
        offramp: true,
        payment_methods: {
          bank: {
            enabled: true,
            label: "Faster Payments",
            quote_type: "bank",
            providers: [{ code: "FPS", name: "Faster Payments", enabled: true, id: "fps-id" }],
          },
        },
      },
    },
  },
};

describe("supportedCurrenciesFromCatalog", () => {
  it("collects currencies from enabled onramp/offramp countries and intl bank", () => {
    expect(supportedCurrenciesFromCatalog(CATALOG).sort()).toEqual(
      ["EUR", "GBP", "KES", "USD"].sort(),
    );
  });

  it("skips disabled countries and intl currencies with neither ramp", () => {
    const codes = supportedCurrenciesFromCatalog(CATALOG);
    expect(codes).not.toContain("NGN");
  });

  it("returns empty when the catalog is missing", () => {
    expect(supportedCurrenciesFromCatalog(null)).toEqual([]);
    expect(supportedCurrenciesFromCatalog(undefined)).toEqual([]);
  });
});

describe("offRampProvidersForRail", () => {
  it("returns enabled providers for a known country + rail", () => {
    const providers = offRampProvidersForRail(CATALOG, "ke", "mobile", "KES");
    expect(providers).toEqual([
      { code: "M PESA", name: "Mobile Wallet (M-PESA)", enabled: true, id: "yc-mpesa-id" },
    ]);
  });

  it("filters out disabled providers", () => {
    const providers = offRampProvidersForRail(CATALOG, "ke", "mobile", "KES");
    expect(providers?.some((p) => p.code === "AIRTEL")).toBe(false);
  });

  it("is case-insensitive on the country ISO code", () => {
    const providers = offRampProvidersForRail(CATALOG, "KE", "bank", "KES");
    expect(providers).toEqual([{ code: "KCB", name: "KCB Bank", enabled: true, id: "yc-kcb-id" }]);
  });

  it("falls back to international_bank currencies when the country entry is disabled", () => {
    const providers = offRampProvidersForRail(CATALOG, "ng", "bank", "NGN");
    expect(providers).toBeNull();
  });

  it("resolves cross-border bank currencies via international_bank", () => {
    const providers = offRampProvidersForRail(CATALOG, "de", "bank", "EUR");
    expect(providers).toEqual([{ code: "SEPA", name: "SEPA Transfer", enabled: true, id: "sepa-id" }]);
  });

  it("ignores an international_bank currency with offramp: false", () => {
    const providers = offRampProvidersForRail(CATALOG, "us", "bank", "USD");
    expect(providers).toBeNull();
  });

  it("returns null for an unrecognized rail type rather than guessing", () => {
    expect(offRampProvidersForRail(CATALOG, "ke", "crypto", "KES")).toBeNull();
  });

  it("returns null when the catalog hasn't loaded yet", () => {
    expect(offRampProvidersForRail(null, "ke", "mobile", "KES")).toBeNull();
    expect(offRampProvidersForRail(undefined, "ke", "mobile", "KES")).toBeNull();
  });

  it("returns null for a country the catalog doesn't mention at all", () => {
    expect(offRampProvidersForRail(CATALOG, "gh", "mobile", "GHS")).toBeNull();
  });
});

describe("onRampProvidersForRail", () => {
  it("returns enabled onramp providers for a known country + rail", () => {
    const providers = onRampProvidersForRail(CATALOG, "ke", "mobile", "KES");
    expect(providers).toEqual([
      { code: "M PESA", name: "Mobile Wallet (M-PESA)", enabled: true, id: "yc-mpesa-on-id" },
    ]);
  });

  it("resolves cross-border bank currencies via international_bank onramp flag", () => {
    const providers = onRampProvidersForRail(CATALOG, "de", "bank", "EUR");
    expect(providers).toEqual([{ code: "SEPA", name: "SEPA Transfer", enabled: true, id: "sepa-id" }]);
  });

  it("ignores an international_bank currency with onramp: false", () => {
    const providers = onRampProvidersForRail(CATALOG, "gb", "bank", "GBP");
    expect(providers).toBeNull();
  });

  it("returns null when the catalog hasn't loaded yet", () => {
    expect(onRampProvidersForRail(null, "ke", "mobile", "KES")).toBeNull();
  });
});

describe("networkIdForProvider", () => {
  const providers = [
    { code: "M PESA", name: "Mobile Wallet (M-PESA)", enabled: true, id: "yc-mpesa-id" },
  ];

  it("matches by exact display name", () => {
    expect(networkIdForProvider(providers, "Mobile Wallet (M-PESA)")).toBe("yc-mpesa-id");
  });

  it("matches by provider code, case-insensitively", () => {
    expect(networkIdForProvider(providers, "m pesa")).toBe("yc-mpesa-id");
  });

  it("returns undefined when nothing matches", () => {
    expect(networkIdForProvider(providers, "Airtel Money")).toBeUndefined();
  });

  it("returns undefined when there's no provider list", () => {
    expect(networkIdForProvider(null, "Mobile Wallet (M-PESA)")).toBeUndefined();
  });
});

describe("providerNamesFromCatalog", () => {
  const catalogProviders = [
    { code: "M PESA", name: "Mobile Wallet (M-PESA)", enabled: true, id: "yc-mpesa-id" },
  ];

  it("uses catalog names when providers are present", () => {
    expect(providerNamesFromCatalog(catalogProviders)).toEqual([
      "Mobile Wallet (M-PESA)",
    ]);
  });

  it("returns empty when catalog has no match (no hardcoded fallback)", () => {
    expect(providerNamesFromCatalog(null)).toEqual([]);
    expect(providerNamesFromCatalog([])).toEqual([]);
    expect(providerNamesFromCatalog(null, ["M-Pesa (Safaricom)"], true)).toEqual([]);
  });
});

describe("offRampCountriesFromCatalog / onRampCountriesFromCatalog", () => {
  it("builds offramp countries with only enabled methods that have providers", () => {
    const countries = offRampCountriesFromCatalog(CATALOG);
    expect(countries.map((c) => c.iso)).toEqual(["eu", "ke", "gb"]);
    const ke = countries.find((c) => c.iso === "ke")!;
    expect(ke.rails.map((r) => r.type)).toEqual(["mobile", "bank"]);
    expect(ke.rails[0].options).toEqual(["Mobile Wallet (M-PESA)"]);
    expect(ke.dialCode).toBe("254");
  });

  it("omits disabled countries and empty mobile methods", () => {
    const countries = offRampCountriesFromCatalog(CATALOG);
    expect(countries.find((c) => c.iso === "ng")).toBeUndefined();
  });

  it("builds onramp countries from onramp + intl onramp currencies", () => {
    const countries = onRampCountriesFromCatalog(CATALOG);
    expect(countries.map((c) => c.code).sort()).toEqual(["EUR", "KES", "USD"]);
  });

  it("returns empty when catalog is missing", () => {
    expect(offRampCountriesFromCatalog(null)).toEqual([]);
    expect(onRampCountriesFromCatalog(undefined)).toEqual([]);
  });
});

describe("catalogApi.get", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("bypasses the browser HTTP cache so a purged backend catalog shows up", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "success", message: "ok", data: {} }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await catalogApi.get({ country: "KE" });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/mboka/v1/supported/catalog?country=KE");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "GET", cache: "no-store" });
  });
});

describe("offramp corridors merged with SWIFT rails", () => {
  // Shape the aggregator returns once a country has both a local corridor and
  // a SWIFT rail: local currency + payment methods, plus `rails`.
  const merged = {
    offramp: {
      countries: {
        KE: {
          country_code: "KE",
          country_name: "Kenya",
          currency: "KES",
          enabled: true,
          payment_methods: {
            mobile_money: {
              enabled: true,
              label: "Mobile Money",
              quote_type: "mobile_money",
              providers: [{ code: "MPESA", name: "M-Pesa", enabled: true, id: "mpesa-id" }],
            },
            bank: {
              enabled: true,
              label: "Bank Transfer",
              quote_type: "bank",
              providers: [{ code: "EQUITY", name: "Equity Bank", enabled: true, id: "eq-id" }],
            },
          },
          rails: [{ type: "BankSwift", label: "SWIFT Transfer", enabled: true, providers: [] }],
        },
        TZ: {
          country_code: "TZ",
          country_name: "Tanzania",
          currency: "TZS",
          enabled: true,
          payment_methods: {
            mobile_money: {
              enabled: true,
              label: "Mobile Money",
              quote_type: "mobile_money",
              providers: [
                { code: "VODACOM - M PESA", name: "M PESA", enabled: true, id: "tz-mpesa" },
                { code: "TIGO", name: "TIGO", enabled: true, id: "tz-tigo" },
              ],
            },
            bank: { enabled: false, label: "Bank Transfer", quote_type: "bank", providers: [] },
          },
          rails: [{ type: "BankSwift", label: "SWIFT Transfer", enabled: true, providers: [] }],
        },
        US: {
          country_code: "US",
          country_name: "United States",
          currency: "USD",
          enabled: true,
          payment_methods: {
            mobile_money: { enabled: false, label: "Mobile Money", quote_type: "mobile_money", providers: [] },
            bank: { enabled: false, label: "Bank Transfer", quote_type: "bank", providers: [] },
          },
          rails: [{ type: "BankSwift", label: "SWIFT Transfer", enabled: true, providers: [] }],
        },
      },
    },
  } as unknown as SupportedCatalogData;

  it("lists Kenya and Tanzania as mobile-money destinations in local currency", () => {
    const countries = offRampCountriesFromCatalog(merged);
    const mobile = countries.filter((c) => c.rails.some((r) => r.type === "mobile"));
    expect(mobile.map((c) => [c.iso, c.code])).toEqual([
      ["ke", "KES"],
      ["tz", "TZS"],
    ]);
    expect(countries.find((c) => c.iso === "ke")!.rails.map((r) => r.type)).toEqual(["mobile", "bank"]);
  });

  it("resolves the real provider ids for Kenya and Tanzania mobile money", () => {
    expect(offRampProvidersForRail(merged, "KE", "mobile", "KES")!.map((p) => p.id)).toEqual(["mpesa-id"]);
    expect(offRampProvidersForRail(merged, "TZ", "mobile", "TZS")!.map((p) => p.id)).toEqual([
      "tz-mpesa",
      "tz-tigo",
    ]);
  });

  it("does not list SWIFT-only countries until SWIFT rails are supported", () => {
    expect(offRampCountriesFromCatalog(merged).map((c) => c.iso)).not.toContain("us");
  });
});

describe("Add money mobile money lists operators only (M-08)", () => {
  const mixed: SupportedCatalogData = {
    onramp: {
      countries: {
        KE: {
          country_code: "KE",
          country_name: "Kenya",
          currency: "KES",
          enabled: true,
          payment_methods: {
            mobile_money: {
              enabled: true,
              label: "Mobile Money",
              quote_type: "mobile_money",
              providers: [
                { code: "M PESA", name: "M-Pesa", enabled: true, id: "mpesa" },
                { code: "ABC", name: "African Banking Corporation", enabled: true, id: "abc" },
                { code: "ABSA", name: "Absa Bank", enabled: true, id: "absa" },
              ],
            },
            bank: {
              enabled: true,
              label: "Bank Transfer",
              quote_type: "bank",
              providers: [{ code: "ABSA", name: "Absa Bank", enabled: true, id: "absa-bank" }],
            },
          },
        },
        BW: {
          country_code: "BW",
          country_name: "Botswana",
          currency: "BWP",
          enabled: true,
          payment_methods: {
            mobile_money: {
              enabled: true,
              label: "Mobile Money",
              quote_type: "mobile_money",
              providers: [
                { code: "ABSA", name: "ABSA", enabled: true, id: "bw-absa" },
                { code: "ACCESS", name: "Access Bank", enabled: true, id: "bw-access" },
              ],
            },
            bank: {
              enabled: true,
              label: "Bank Transfer",
              quote_type: "bank",
              providers: [{ code: "ACCESS", name: "Access Bank", enabled: true, id: "bw-access-bank" }],
            },
          },
        },
      },
    },
    offramp: {
      countries: {
        KE: {
          country_code: "KE",
          country_name: "Kenya",
          currency: "KES",
          enabled: true,
          payment_methods: {
            mobile_money: {
              enabled: true,
              label: "Mobile Money",
              quote_type: "mobile_money",
              providers: [
                { code: "M PESA", name: "M-Pesa", enabled: true, id: "mpesa" },
                { code: "ABSA", name: "Absa Bank", enabled: true, id: "absa" },
              ],
            },
          },
        },
      },
    },
  };

  it("recognises banks by the word bank/banking or the Absa brand, not operators", () => {
    expect(isBankProvider({ code: "ABC", name: "African Banking Corporation" })).toBe(true);
    expect(isBankProvider({ code: "X", name: "Absa Bank" })).toBe(true);
    expect(isBankProvider({ code: "ABSA", name: "ABSA" })).toBe(true);
    expect(isBankProvider({ code: "ACCESS", name: "Access Bank" })).toBe(true);
    for (const name of ["M-Pesa", "Mobile Wallet (M-PESA)", "Airtel Money", "MTN MoMo", "Orange Money", "TIGO", "Equitel"]) {
      expect(isBankProvider({ code: name.toUpperCase(), name })).toBe(false);
    }
  });

  it("drops banks from the onramp mobile money providers", () => {
    expect(onRampProvidersForRail(mixed, "KE", "mobile", "KES")?.map((p) => p.name)).toEqual(["M-Pesa"]);
    expect(onRampProvidersForRail(mixed, "BW", "mobile", "BWP")).toBeNull();
  });

  it("keeps banks on the bank rail", () => {
    expect(onRampProvidersForRail(mixed, "KE", "bank", "KES")?.map((p) => p.name)).toEqual(["Absa Bank"]);
  });

  it("a country whose mobile money is only banks offers no mobile money rail", () => {
    const corridors = onRampCountriesFromCatalog(mixed);
    const ke = corridors.find((c) => c.iso === "ke");
    const bw = corridors.find((c) => c.iso === "bw");
    expect(ke?.rails.find((r) => r.type === "mobile")?.options).toEqual(["M-Pesa"]);
    expect(bw?.rails.map((r) => r.type)).toEqual(["bank"]);
  });

  it("leaves the Send (offramp) catalog as it was", () => {
    expect(offRampProvidersForRail(mixed, "KE", "mobile", "KES")?.map((p) => p.name)).toEqual(["M-Pesa", "Absa Bank"]);
  });
});

describe("onRampMinDeposit", () => {
  const data: SupportedCatalogData = {
    onramp: { countries: { KE: { ...CATALOG.onramp!.countries.KE, min_deposit: 660 } } },
    international_bank: {
      currencies: { EUR: { currency: "EUR", label: "Euro", onramp: true, offramp: true, payment_methods: {}, min_deposit: 4.8 } },
    },
  };

  it("reads country and international rows", () => {
    expect(onRampMinDeposit(data, "ke", "KES")).toBe(660);
    expect(onRampMinDeposit(data, "eu", "EUR")).toBe(4.8);
  });

  it("is null when the catalog publishes none", () => {
    expect(onRampMinDeposit(CATALOG, "ke", "KES")).toBeNull();
    expect(onRampMinDeposit(undefined, "ke", "KES")).toBeNull();
  });
});
