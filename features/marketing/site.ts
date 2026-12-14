/**
 * Public marketing site constants for mboka.finance.
 *
 * Mboka targets business-banking searches (accounts, cards, payouts);
 * API / developer / stablecoin-infrastructure searches belong to the
 * ElementPay site, which these pages link to instead of duplicating.
 */
// The deployment redirects mboka.finance → www.mboka.finance, so canonicals,
// the sitemap and structured data must use the www host or they point at a redirect.
export const SITE_URL = "https://www.mboka.finance";
export const SITE_NAME = "Mboka";
export const ELEMENTPAY_URL = "https://www.elementpay.net";

/**
 * Other names people search for us by. "Mboka" alone is also a common
 * Lingala word (and songs, towns), so these give search and AI engines a
 * phrase that only means this product.
 */
export const SITE_ALTERNATE_NAMES = ["Mboka by ElementPay", "Mboka Finance", "Mboka business account"];

/**
 * Official profiles that are ours (schema.org `sameAs`). They tie the brand
 * to one entity for Google's Knowledge Graph and AI answer engines. Add only
 * live URLs we control (LinkedIn, X, Crunchbase, app store, Wikidata).
 * Empty → `sameAs` is omitted.
 */
export const SITE_SAME_AS: string[] = [];

/**
 * Date the public marketing copy was last reviewed. Drives sitemap
 * `lastModified` and the "Updated" label — bump it when the copy changes,
 * so crawlers aren't told every page changed on every request.
 */
export const CONTENT_UPDATED = "2026-12-14";

export const SIGNUP_PATH = "/signup";

export function absoluteUrl(path: string): string {
  return path === "/" ? SITE_URL : `${SITE_URL}${path}`;
}
