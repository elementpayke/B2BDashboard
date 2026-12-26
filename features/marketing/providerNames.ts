/**
 * Public display names for catalog providers. The catalog passes partner
 * labels through as-is ("MTN_Rwanda", "Mtn Mobile Money BJ", "M PESA"), which
 * is fine in the app but not in page titles and search snippets. Known
 * operators get their usual name; anything else is only tidied, never
 * renamed. Duplicates that collapse to one name are merged.
 */
const KNOWN_OPERATORS: [RegExp, string][] = [
  [/^m[\s_-]*pesa\b/i, "M-Pesa"],
  [/^mtn\b/i, "MTN"],
  [/^airtel\b/i, "Airtel"],
  [/^orange\b/i, "Orange"],
  [/^moov\b/i, "Moov"],
  [/^tigo\b/i, "Tigo"],
  [/^wave\b/i, "Wave"],
  [/^togocel+\b/i, "Togocel"],
  [/^tnm\b/i, "TNM"],
  [/^vodacom\b/i, "Vodacom"],
];

export function providerDisplayName(raw: string): string {
  const tidy = raw.replace(/_/g, " ").replace(/\s+/g, " ").trim();
  for (const [pattern, name] of KNOWN_OPERATORS) if (pattern.test(tidy)) return name;
  return tidy;
}

export function providerDisplayNames(raw: string[]): string[] {
  return [...new Set(raw.map(providerDisplayName).filter(Boolean))];
}
