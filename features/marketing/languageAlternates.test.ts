import { describe, expect, it } from "vitest";
import { designPageMetadata } from "./DesignPageView";
import { findDesignPage, isKnownPath } from "./designPages";
import { LANGUAGE_PAIRS, languageAlternates, pathLanguage } from "./languageAlternates";

describe("language alternates", () => {
  it("links each pair both ways with English as x-default", () => {
    for (const pair of LANGUAGE_PAIRS) {
      const expected = { en: pair.en, fr: pair.fr, "x-default": pair.en };
      expect(languageAlternates(pair.en)).toEqual(expected);
      expect(languageAlternates(pair.fr)).toEqual(expected);
      expect(isKnownPath(pair.en), pair.en).toBe(true);
      expect(isKnownPath(pair.fr), pair.fr).toBe(true);
    }
  });

  it("has nothing for single-language pages", () => {
    expect(languageAlternates("/pricing")).toBeUndefined();
  });

  it("puts the alternates on the French design page's metadata", () => {
    const meta = designPageMetadata(findDesignPage("fr/paiements-senegal")!);
    expect(meta.alternates?.languages).toEqual({
      en: "/payouts/senegal",
      fr: "/fr/paiements-senegal",
      "x-default": "/payouts/senegal",
    });
  });

  it("reads the language from the path", () => {
    expect(pathLanguage("/fr/paiements-senegal")).toBe("fr");
    expect(pathLanguage("/pricing")).toBe("en");
  });
});
