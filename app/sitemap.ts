import type { MetadataRoute } from "next";
import { loadPayoutCountriesOrEmpty } from "@/features/marketing/coverage";
import { designPublicPages } from "@/features/marketing/designPages";
import { payoutPages, staticPublicPages } from "@/features/marketing/pages";
import { languageAlternates } from "@/features/marketing/languageAlternates";
import { CONTENT_UPDATED, absoluteUrl } from "@/features/marketing/site";

// Per request so an outage is never cached as the listing; the catalog
// fetch itself is cached for 24h (features/marketing/coverage.ts).
export const dynamic = "force-dynamic";

/**
 * Public, indexable pages only (features/marketing/pages.ts). Auth screens
 * and the app are disallowed in robots.ts and deliberately left out.
 * `lastModified` is the copy's review date, not "now" — telling crawlers
 * every page changed on every fetch makes them ignore the field.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = [
    ...staticPublicPages(),
    ...designPublicPages(),
    ...payoutPages(await loadPayoutCountriesOrEmpty()),
  ];
  return pages.map((p) => {
    const languages = languageAlternates(p.path);
    return {
      url: absoluteUrl(p.path),
      lastModified: CONTENT_UPDATED,
      changeFrequency: p.section === "Payouts" ? "daily" : "monthly",
      priority: p.path === "/" ? 1 : p.path.split("/").length === 2 ? 0.8 : 0.6,
      ...(languages ? { alternates: { languages: absoluteLanguages(languages) } } : {}),
    };
  });
}

/** hreflang map with absolute URLs, as sitemaps require. */
function absoluteLanguages(languages: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(languages).map(([lang, path]) => [lang, absoluteUrl(path)]));
}
