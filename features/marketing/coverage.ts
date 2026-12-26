import { callMboka } from "@/lib/server/mbokaCall";
import {
  offRampCountriesFromCatalog,
  onRampCountriesFromCatalog,
  type CatalogCorridorCountry,
  type SupportedCatalogData,
} from "@/lib/services/catalog";
import { providerDisplayNames } from "./providerNames";

/**
 * Payout coverage for the public pages, read from the live, public
 * `GET /api/v1/supported/catalog` (the same source the Send flow uses). Nothing
 * here is a hardcoded country list: if the catalog says a corridor is off,
 * its page disappears on the next revalidation.
 */

/** Re-read the catalog at most once a day (Mboka caches it 6h upstream). */
export const COVERAGE_REVALIDATE_SECONDS = 86_400;

export type PayoutCountry = CatalogCorridorCountry & {
  slug: string;
  currency: string;
  /** The same country also supports collections (onramp) in the catalog. */
  collections: CatalogCorridorCountry["rails"];
};

export class CoverageUnavailableError extends Error {}

export function countrySlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Pure: catalog → payout countries with slugs (exported for tests). */
export function payoutCountriesFromCatalog(data: SupportedCatalogData): PayoutCountry[] {
  const onramp = new Map(onRampCountriesFromCatalog(data).map((c) => [c.iso, c.rails]));
  const offramp = data.offramp?.countries ?? {};
  const currencyByIso = new Map(
    Object.values(offramp).map((c) => [c.country_code?.toLowerCase(), c.currency]),
  );
  return offRampCountriesFromCatalog(data)
    // Only real countries get a page; international bank currencies (no ISO
    // country) are covered by the account pages instead.
    .filter((c) => /^[a-z]{2}$/.test(c.iso) && c.rails.length > 0 && currencyByIso.has(c.iso))
    .map((c) => ({
      ...c,
      rails: withDisplayNames(c.rails),
      slug: countrySlug(c.name),
      currency: currencyByIso.get(c.iso) ?? c.code,
      collections: withDisplayNames(onramp.get(c.iso) ?? []),
    }));
}

function withDisplayNames(rails: CatalogCorridorCountry["rails"]): CatalogCorridorCountry["rails"] {
  return rails.map((r) => ({ ...r, options: providerDisplayNames(r.options) }));
}

/**
 * Throws CoverageUnavailableError when the catalog can't be read, so pages
 * render a 5xx (crawlers retry) instead of a 404 (crawlers drop the URL).
 */
export async function loadPayoutCountries(): Promise<PayoutCountry[]> {
  let res: Response;
  try {
    res = await callMboka("/api/v1/supported/catalog", {
      next: { revalidate: COVERAGE_REVALIDATE_SECONDS },
    } as RequestInit);
  } catch (err) {
    throw new CoverageUnavailableError(`Catalog request failed: ${String(err)}`);
  }
  if (!res.ok) throw new CoverageUnavailableError(`Catalog returned ${res.status}`);
  const json = (await res.json().catch(() => null)) as
    | { status?: string; data?: SupportedCatalogData }
    | null;
  if (!json || json.status !== "success" || !json.data) {
    throw new CoverageUnavailableError("Catalog response was not a success envelope");
  }
  return payoutCountriesFromCatalog(json.data);
}

/** For build-time listings (sitemap, llms.txt): empty instead of throwing. */
export async function loadPayoutCountriesOrEmpty(): Promise<PayoutCountry[]> {
  try {
    return await loadPayoutCountries();
  } catch {
    return [];
  }
}
