import { describe, expect, it } from "vitest";
import { findDesignPage } from "./designPages";
import {
  formatRate,
  liveRatesJsonLd,
  parseLiveRates,
  withLiveRates,
} from "./liveRates";

const text = (n: unknown): string =>
  typeof n === "string"
    ? n
    : ((n as { k?: unknown[] }).k ?? []).map(text).join(" ");

describe("live exchange rates", () => {
  const page = findDesignPage("exchange-rates")!;

  it("parses the API envelope and drops bad values", () => {
    const live = parseLiveRates(
      {
        status: "success",
        data: { base: "USD", rates: { KES: 129.1, NGN: "x", ZAR: -1 } },
      },
      "2026-12-16T10:00:00Z",
    );
    expect(live).toEqual({
      base: "USD",
      rates: { KES: 129.1 },
      asOf: "2026-12-16T10:00:00Z",
    });
    expect(parseLiveRates(null, "x")).toBeNull();
    expect(
      parseLiveRates({ data: { base: "EUR", rates: { KES: 140 } } }, "x"),
    ).toBeNull();
    expect(
      parseLiveRates({ data: { base: "USD", rates: {} } }, "x"),
    ).toBeNull();
  });

  it("replaces the design's sample rows with live ones", () => {
    const html = text({
      k: withLiveRates(page, {
        base: "USD",
        rates: { KES: 129.1, NGN: 1534.2 },
        asOf: "2026-12-16T10:00:00Z",
      }).main,
    });
    expect(html).toContain("1 USD ≈ 1,534 NGN");
    expect(html).toContain("1 USD ≈ 129 KES");
    expect(html).toContain("2026-12-16");
    expect(html).not.toContain("128.65");
    expect(html).not.toContain("November 2026");
  });

  it("fails closed with — and no sample numbers when the API is down", () => {
    const html = text({ k: withLiveRates(page, null).main });
    expect(html).toContain("—");
    expect(html).not.toContain("128.65");
    expect(html).toContain("unavailable right now");
    expect(liveRatesJsonLd(null)).toEqual([]);
  });

  it("formats small and large rates", () => {
    expect(formatRate(17.4234)).toBe("17.42");
    expect(formatRate(3720.4)).toBe("3,720");
  });

  it("emits ExchangeRateSpecification per pair", () => {
    const [spec] = liveRatesJsonLd({
      base: "USD",
      rates: { KES: 129.1 },
      asOf: "2026-12-16T10:00:00Z",
    });
    expect(spec["@type"]).toBe("ExchangeRateSpecification");
    expect(spec.currentExchangeRate).toMatchObject({
      price: 129.1,
      priceCurrency: "KES",
    });
  });
});
