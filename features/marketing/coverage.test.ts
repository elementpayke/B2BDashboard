import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/mbokaCall", () => ({ callMboka: vi.fn() }));

import { callMboka } from "@/lib/server/mbokaCall";
import type { SupportedCatalogData } from "@/lib/services/catalog";
import {
  CoverageUnavailableError,
  countrySlug,
  loadPayoutCountries,
  loadPayoutCountriesOrEmpty,
  payoutCountriesFromCatalog,
} from "./coverage";

const method = (label: string, providers: string[], enabled = true) => ({
  enabled,
  label,
  // Rail type comes from quote_type (lib/services/catalog.ts QUOTE_TYPE_TO_RAIL).
  quote_type: /bank|sepa/i.test(label) ? "bank" : "mobile_money",
  providers: providers.map((name) => ({ code: name.toLowerCase(), name, enabled: true })),
});

const CATALOG: SupportedCatalogData = {
  offramp: {
    countries: {
      KE: {
        country_code: "KE",
        country_name: "Kenya",
        currency: "KES",
        enabled: true,
        payment_methods: { mobile_money: method("Mobile money", ["M-Pesa"]) },
      },
      CI: {
        country_code: "CI",
        country_name: "Côte d'Ivoire",
        currency: "XOF",
        enabled: true,
        payment_methods: { mobile_money: method("Mobile money", ["Orange Money"]) },
      },
      NG: {
        country_code: "NG",
        country_name: "Nigeria",
        currency: "NGN",
        enabled: false,
        payment_methods: { bank_transfer: method("Bank transfer", ["Bank"]) },
      },
    },
  },
  onramp: {
    countries: {
      KE: {
        country_code: "KE",
        country_name: "Kenya",
        currency: "KES",
        enabled: true,
        payment_methods: { mobile_money: method("Mobile money", ["M-Pesa"]) },
      },
    },
  },
  international_bank: {
    currencies: {
      EUR: { currency: "EUR", label: "Euro", onramp: true, offramp: true, payment_methods: { bank_transfer: method("SEPA", ["SEPA"]) } },
    },
  },
};

describe("countrySlug", () => {
  it("strips accents and punctuation", () => {
    expect(countrySlug("Côte d'Ivoire")).toBe("cote-d-ivoire");
    expect(countrySlug("Democratic Republic of the Congo")).toBe("democratic-republic-of-the-congo");
    expect(countrySlug("Trinidad & Tobago")).toBe("trinidad-and-tobago");
  });
});

describe("payoutCountriesFromCatalog", () => {
  it("keeps only enabled offramp countries, never international bank currencies", () => {
    const countries = payoutCountriesFromCatalog(CATALOG);
    expect(countries.map((c) => c.name).sort()).toEqual(["Côte d'Ivoire", "Kenya"]);
  });

  it("adds slug, currency, provider names and collection rails", () => {
    const kenya = payoutCountriesFromCatalog(CATALOG).find((c) => c.slug === "kenya");
    expect(kenya).toMatchObject({ currency: "KES", iso: "ke" });
    expect(kenya?.rails[0].options).toEqual(["M-Pesa"]);
    expect(kenya?.collections).toHaveLength(1);
    const ci = payoutCountriesFromCatalog(CATALOG).find((c) => c.iso === "ci");
    expect(ci?.collections).toEqual([]);
  });

  it("returns nothing for an empty catalog", () => {
    expect(payoutCountriesFromCatalog({})).toEqual([]);
  });
});

describe("loadPayoutCountries", () => {
  const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("reads the success envelope", async () => {
    vi.mocked(callMboka).mockResolvedValueOnce(ok({ status: "success", data: CATALOG }));
    expect((await loadPayoutCountries()).length).toBe(2);
  });

  it("fails closed on an error status, a bad envelope or a network error", async () => {
    vi.mocked(callMboka).mockResolvedValueOnce(ok({ status: "error" }, 502));
    await expect(loadPayoutCountries()).rejects.toBeInstanceOf(CoverageUnavailableError);
    vi.mocked(callMboka).mockResolvedValueOnce(ok({ status: "error", data: null }));
    await expect(loadPayoutCountries()).rejects.toBeInstanceOf(CoverageUnavailableError);
    vi.mocked(callMboka).mockRejectedValueOnce(new Error("ECONNREFUSED"));
    await expect(loadPayoutCountries()).rejects.toBeInstanceOf(CoverageUnavailableError);
  });

  it("the listing variant returns an empty list instead of throwing", async () => {
    vi.mocked(callMboka).mockRejectedValueOnce(new Error("down"));
    await expect(loadPayoutCountriesOrEmpty()).resolves.toEqual([]);
  });
});
