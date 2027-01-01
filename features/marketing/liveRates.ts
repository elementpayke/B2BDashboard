import { callMboka } from "@/lib/server/mbokaCall";
import type { DesignNode, DesignPage } from "./designPages";
import { SITE_URL } from "./site";
import type { JsonLdObject } from "./jsonLd";

/**
 * Live rates for /exchange-rates, read on the server from the public
 * `GET /api/v1/exchange-rates` (USD base; Mboka-Backend app/routes/dashboard.py)
 * so crawlers and answer engines see real figures. Fails closed: if the API
 * is down the table shows "—", never the design's sample numbers.
 */
export const LIVE_RATES_REVALIDATE_SECONDS = 3600;

export type LiveRates = {
  base: string;
  rates: Record<string, number>;
  asOf: string;
};

const NAMES: Record<string, string> = {
  KES: "Kenyan shilling",
  NGN: "Nigerian naira",
  GHS: "Ghanaian cedi",
  UGX: "Ugandan shilling",
  TZS: "Tanzanian shilling",
  ZAR: "South African rand",
  MWK: "Malawian kwacha",
};

/** Pure: API envelope → usable rates, or null when anything is off. */
export function parseLiveRates(json: unknown, asOf: string): LiveRates | null {
  const data = (
    json as {
      status?: string;
      data?: { base?: unknown; rates?: unknown };
    } | null
  )?.data;
  if (
    !data ||
    typeof data.base !== "string" ||
    // The page labels every row "1 USD ≈ …": any other base fails closed.
    data.base.toUpperCase() !== "USD" ||
    !data.rates ||
    typeof data.rates !== "object"
  )
    return null;
  const rates: Record<string, number> = {};
  for (const [code, value] of Object.entries(
    data.rates as Record<string, unknown>,
  )) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0)
      rates[code.toUpperCase()] = value;
  }
  return Object.keys(rates).length
    ? { base: data.base.toUpperCase(), rates, asOf }
    : null;
}

export async function loadLiveRates(): Promise<LiveRates | null> {
  try {
    const res = await callMboka("/api/v1/exchange-rates", {
      next: { revalidate: LIVE_RATES_REVALIDATE_SECONDS },
    } as RequestInit);
    if (!res.ok) return null;
    return parseLiveRates(
      await res.json().catch(() => null),
      new Date().toISOString(),
    );
  } catch {
    return null;
  }
}

export function formatRate(value: number): string {
  return value.toLocaleString("en-US", {
    maximumFractionDigits: value >= 100 ? 0 : 2,
    minimumFractionDigits: value >= 100 ? 0 : 2,
  });
}

const row = (pair: string, rate: string, updated: string): DesignNode => ({
  t: "tr",
  k: [
    { t: "th", a: { scope: "row" }, k: [pair] },
    { t: "td", k: [rate] },
    { t: "td", k: [updated] },
  ],
});

function mapNodes(
  nodes: DesignNode[],
  fn: (n: Exclude<DesignNode, string>) => DesignNode | null,
): DesignNode[] {
  return nodes.map((n) => {
    if (typeof n === "string") return n;
    const replaced = fn(n);
    if (replaced) return replaced;
    return n.k ? { ...n, k: mapNodes(n.k, fn) } : n;
  });
}

/**
 * The design's /exchange-rates page with its sample table and "last updated
 * in November 2026" sentence replaced by the live snapshot (or "—").
 */
export function withLiveRates(
  page: DesignPage,
  live: LiveRates | null,
): DesignPage {
  const day = live ? live.asOf.slice(0, 10) : "—";
  const codes = live ? Object.keys(live.rates).sort() : Object.keys(NAMES);
  const rows = codes.map((code) =>
    row(
      `USD → ${code}`,
      live?.rates[code]
        ? `1 USD ≈ ${formatRate(live.rates[code])} ${code}`
        : "—",
      day,
    ),
  );
  const answer = live
    ? `These are indicative mid-market reference rates, refreshed hourly (last ${day}). The rate you get is shown on your quote before you confirm and is locked for 30 seconds. The Mboka fee is 0.20% per payout and the FX margin is 0.50%, each shown on the quote.`
    : "Live reference rates are unavailable right now. The rate you get is always shown on your quote before you confirm and is locked for 30 seconds. The Mboka fee is 0.20% per payout and the FX margin is 0.50%, each shown on the quote.";
  return {
    ...page,
    main: mapNodes(page.main, (n) => {
      if (n.t === "tbody") return { ...n, k: rows };
      if (
        n.t === "p" &&
        n.k?.some(
          (k) =>
            typeof k === "string" &&
            k.startsWith("These rates are indicative only"),
        )
      )
        return { ...n, k: [answer] };
      return null;
    }),
  };
}

/** schema.org ExchangeRateSpecification for each live pair. */
export function liveRatesJsonLd(live: LiveRates | null): JsonLdObject[] {
  if (!live) return [];
  return Object.entries(live.rates).map(([code, rate]) => ({
    "@context": "https://schema.org",
    "@type": "ExchangeRateSpecification",
    name: `USD to ${NAMES[code] ?? code}`,
    currency: live.base,
    currentExchangeRate: {
      "@type": "UnitPriceSpecification",
      price: rate,
      priceCurrency: code,
      validFrom: live.asOf,
    },
    url: `${SITE_URL}/exchange-rates`,
  }));
}
