/**
 * Pages that exist in more than one language. Each pair links both ways
 * (hreflang) so search engines show the right language instead of treating
 * the two as duplicates. English is the x-default.
 */
type Pair = { en: string; fr: string };

export const LANGUAGE_PAIRS: Pair[] = [{ en: "/payouts/senegal", fr: "/fr/paiements-senegal" }];

/** `{ en, fr, x-default }` for a path in a pair, or undefined. */
export function languageAlternates(path: string): Record<string, string> | undefined {
  const pair = LANGUAGE_PAIRS.find((p) => p.en === path || p.fr === path);
  return pair ? { en: pair.en, fr: pair.fr, "x-default": pair.en } : undefined;
}

/** Language of a public path ("fr" for /fr/…). */
export function pathLanguage(path: string): "en" | "fr" {
  return path.startsWith("/fr/") ? "fr" : "en";
}
