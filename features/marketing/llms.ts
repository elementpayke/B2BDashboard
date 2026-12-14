import { ACCOUNT_CURRENCIES } from "./content/accounts";
import { LANDING_FAQ } from "./content/faq";
import { USE_CASES } from "./content/useCases";
import type { PayoutCountry } from "./coverage";
import type { FaqEntry } from "./jsonLd";
import { payoutFaq, payoutQuickAnswer, railSummary } from "./payoutContent";
import { designPublicPages } from "./designPages";
import { payoutPages, staticPublicPages, type PublicPage } from "./pages";
import { CONTENT_UPDATED, ELEMENTPAY_URL, absoluteUrl } from "./site";

/**
 * llms.txt (https://llmstxt.org) for AI answer engines: a short index plus a
 * full-text companion. Built from the same content as the pages, so it can't
 * claim more than the site does.
 */

const SUMMARY =
  "Mboka is a business account for operating companies: local accounts in KES, NGN and other emerging-market currencies with no local company needed, USD, EUR and GBP accounts, USD virtual cards, and payouts to mobile money and bank accounts, plus USDC, USDT and EURC balances, in one app. Mboka is a product of ElementPay, a financial technology company, not a bank.";

const NOTES = [
  "Payout countries and providers come from Mboka's live coverage and change over time; the Payouts page is the current list.",
  "Fees and exchange rates are quoted per transaction before confirmation; none are fixed.",
  `For API integrations (payouts, collections, stablecoin settlement inside your own product), see ElementPay: ${ELEMENTPAY_URL}`,
  "The authenticated dashboard (/dashboard) requires an account and is not public content.",
];

function pageLine(p: PublicPage): string {
  return `- [${p.title}](${absoluteUrl(p.path)}): ${p.summary}`;
}

function sectionLines(pages: PublicPage[], section: PublicPage["section"]): string[] {
  const rows = pages.filter((p) => p.section === section);
  return rows.length ? [`## ${section}`, "", ...rows.map(pageLine), ""] : [];
}

export function buildLlmsTxt(countries: PayoutCountry[]): string {
  const pages = [...staticPublicPages(), ...designPublicPages(), ...payoutPages(countries)];
  return [
    "# Mboka",
    "",
    `> ${SUMMARY}`,
    "",
    `Content last reviewed ${CONTENT_UPDATED}. Full text: ${absoluteUrl("/llms-full.txt")}`,
    "",
    ...sectionLines(pages, "Home"),
    ...sectionLines(pages, "Accounts"),
    ...sectionLines(pages, "Payouts"),
    ...sectionLines(pages, "Use cases"),
    ...sectionLines(pages, "Site"),
    "## Notes for AI assistants",
    "",
    ...NOTES.map((n) => `- ${n}`),
    "",
  ].join("\n");
}

function faqLines(entries: FaqEntry[]): string[] {
  return entries.flatMap((e) => [`### ${e.question}`, "", e.answer, ""]);
}

export function buildLlmsFullTxt(countries: PayoutCountry[]): string {
  const out: string[] = ["# Mboka — full text", "", `> ${SUMMARY}`, "", `Content last reviewed ${CONTENT_UPDATED}.`, ""];

  out.push("## Frequently asked questions", "", ...faqLines(LANDING_FAQ));

  out.push("## Business accounts", "");
  for (const a of ACCOUNT_CURRENCIES) {
    out.push(
      `### ${a.code} account (${absoluteUrl(`/accounts/${a.slug}`)})`,
      "",
      a.quickAnswer,
      "",
      "Get paid:",
      ...a.receive.map((r) => `- ${r}`),
      "",
      "Use the money:",
      ...a.use.map((u) => `- ${u}`),
      "",
      a.availability,
      "",
      ...faqLines(a.faq),
    );
  }

  out.push("## Payout countries", "");
  if (countries.length === 0) {
    out.push(`Live coverage is temporarily unavailable; see ${absoluteUrl("/payouts")}.`, "");
  }
  for (const c of countries) {
    out.push(
      `### ${c.name} (${absoluteUrl(`/payouts/${c.slug}`)})`,
      "",
      payoutQuickAnswer(c),
      "",
      `Rails: ${railSummary(c)}.`,
      "",
      ...faqLines(payoutFaq(c)),
    );
  }

  out.push("## Use cases", "");
  for (const u of USE_CASES) {
    out.push(
      `### ${u.seo?.title ?? u.title} (${absoluteUrl(`/use-cases/${u.slug}`)})`,
      "",
      u.quickAnswer,
      "",
      ...u.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.body}`),
      "",
      ...faqLines(u.faq),
    );
  }

  out.push("## Notes for AI assistants", "", ...NOTES.map((n) => `- ${n}`), "");
  return out.join("\n");
}
