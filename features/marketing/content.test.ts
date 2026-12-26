import { describe, expect, it } from "vitest";
import { ACCOUNT_CURRENCIES } from "./content/accounts";
import { LANDING_FAQ } from "./content/faq";
import { LANDING_FOOTER_LINKS } from "./content/footerLinks";
import { USE_CASES } from "./content/useCases";
import type { PayoutCountry } from "./coverage";
import { faqPageJsonLd, serializeJsonLd } from "./jsonLd";
import { buildLlmsFullTxt, buildLlmsTxt } from "./llms";
import { payoutFaq, payoutQuickAnswer } from "./payoutContent";
import { staticPublicPages } from "./pages";

const KENYA: PayoutCountry = {
  code: "KES",
  name: "Kenya",
  iso: "ke",
  slug: "kenya",
  currency: "KES",
  rails: [
    { type: "mobile", label: "Mobile money", options: ["M-Pesa"], field: "", placeholder: "", arrival: "Arrives in seconds" },
  ],
  collections: [],
};

const PAGE_PATHS = new Set(staticPublicPages().map((p) => p.path));

describe("public page content", () => {
  it("has unique slugs", () => {
    const slugs = [...ACCOUNT_CURRENCIES.map((a) => a.slug), ...USE_CASES.map((u) => u.slug)];
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("only links internally to pages that exist", () => {
    const hrefs = [...USE_CASES.flatMap((u) => u.related.map((r) => r.href)), ...LANDING_FOOTER_LINKS.map((l) => l.href)];
    for (const href of hrefs) expect(PAGE_PATHS, href).toContain(href);
  });

  it("never names a currency Mboka doesn't issue account details in", () => {
    // Must match the rails Mboka provisions local bank details for
    // (Mboka-Backend app/services/deposit_accounts/supported_rails.py) plus USD and EUR.
    expect(ACCOUNT_CURRENCIES.map((a) => a.code).sort()).toEqual([
      "AED", "CAD", "EUR", "GBP", "GHS", "KES", "MXN", "NGN", "USD",
    ]);
  });

  it("keeps quick answers short enough to be quoted whole", () => {
    const answers = [
      ...ACCOUNT_CURRENCIES.map((a) => a.quickAnswer),
      ...USE_CASES.map((u) => u.quickAnswer),
      ...LANDING_FAQ.map((f) => f.answer),
    ];
    for (const a of answers) expect(a.split(/\s+/).length, a).toBeLessThanOrEqual(60);
  });
});

describe("structured data", () => {
  it("builds FAQPage entries from the visible questions", () => {
    const data = faqPageJsonLd(LANDING_FAQ);
    expect(data["@type"]).toBe("FAQPage");
    expect((data.mainEntity as unknown[]).length).toBe(LANDING_FAQ.length);
  });

  it("escapes < so copy can never close the script tag", () => {
    const out = serializeJsonLd({ "@type": "Thing", name: "</script><b>" });
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out).name).toBe("</script><b>");
  });
});

describe("payout copy", () => {
  it("only states providers and timings that came from the catalog", () => {
    expect(payoutQuickAnswer(KENYA)).toContain("mobile money (M-Pesa)");
    const timing = payoutFaq(KENYA).find((f) => f.question.includes("How long"));
    expect(timing?.answer).toBe("Mobile money: arrives in seconds.");
    expect(payoutFaq(KENYA).some((f) => f.question.includes("collect"))).toBe(false);
  });
});

describe("llms.txt", () => {
  it("lists every public page and live payout pages", () => {
    const txt = buildLlmsTxt([KENYA]);
    expect(txt.startsWith("# Mboka\n\n> ")).toBe(true);
    for (const path of PAGE_PATHS) expect(txt).toContain(path === "/" ? "https://www.mboka.finance)" : `https://www.mboka.finance${path})`);
    expect(txt).toContain("https://www.mboka.finance/payouts/kenya");
  });

  it("says coverage is unavailable instead of inventing countries", () => {
    expect(buildLlmsFullTxt([])).toContain("Live coverage is temporarily unavailable");
    expect(buildLlmsFullTxt([KENYA])).toContain("### Kenya");
  });
});
