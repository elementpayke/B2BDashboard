/**
 * Public marketing site constants for mboka.finance.
 *
 * Mboka targets business-banking searches (accounts, cards, payouts);
 * API / developer / stablecoin-infrastructure searches belong to the
 * ElementPay site, which these pages link to instead of duplicating.
 */
export const SITE_URL = "https://mboka.finance";
export const SITE_NAME = "Mboka";
export const ELEMENTPAY_URL = "https://www.elementpay.net";

/**
 * Date the public marketing copy was last reviewed. Drives sitemap
 * `lastModified` and the "Updated" label — bump it when the copy changes,
 * so crawlers aren't told every page changed on every request.
 */
export const CONTENT_UPDATED = "2026-12-05";

export const SIGNUP_PATH = "/signup";

export function absoluteUrl(path: string): string {
  return path === "/" ? SITE_URL : `${SITE_URL}${path}`;
}
