import { ACCOUNT_CURRENCIES } from "./content/accounts";
import { BLOG_POSTS } from "./content/blog";
import { COMPARISONS } from "./content/comparisons";
import { USE_CASES } from "./content/useCases";
import type { PayoutCountry } from "./coverage";

/**
 * Every public, indexable page. The sitemap and llms.txt are generated from
 * this list, so a new page appears in both by being added here.
 */
export type PublicPage = {
  path: string;
  title: string;
  summary: string;
  section: "Home" | "Accounts" | "Payouts" | "Use cases" | "Site";
};

export function staticPublicPages(): PublicPage[] {
  return [
    {
      path: "/",
      title: "Mboka",
      summary: "Local and global business accounts, USD virtual cards and cross-border payouts for operating companies, with no local company needed.",
      section: "Home",
    },
    {
      path: "/accounts",
      title: "Business accounts",
      summary: "Currencies Mboka issues business account details in, and how each one is funded and used.",
      section: "Accounts",
    },
    ...ACCOUNT_CURRENCIES.map((a) => ({
      path: `/accounts/${a.slug}`,
      title: a.title,
      summary: a.quickAnswer,
      section: "Accounts" as const,
    })),
    {
      path: "/payouts",
      title: "Payout countries",
      summary: "Countries Mboka pays out to, by mobile money and bank, from live coverage.",
      section: "Payouts",
    },
    {
      path: "/use-cases",
      title: "Use cases",
      summary: "How businesses use Mboka to pay contractors and suppliers and to get paid from abroad.",
      section: "Use cases",
    },
    ...USE_CASES.map((u) => ({
      path: `/use-cases/${u.slug}`,
      title: u.seo?.title ?? u.title,
      summary: u.seo?.description ?? u.quickAnswer,
      section: "Use cases" as const,
    })),
    {
      path: "/compare",
      title: "Compare Mboka",
      summary: "How Mboka compares with other business accounts and with traditional banks.",
      section: "Site",
    },
    ...COMPARISONS.map((c) => ({
      path: `/${c.slug}`,
      title: c.title,
      summary: c.quickAnswer,
      section: "Site" as const,
    })),
    ...BLOG_POSTS.map((b) => ({
      path: `/blog/${b.slug}`,
      title: b.title,
      summary: b.description,
      section: "Site" as const,
    })),
  ];
}

export function payoutPages(countries: PayoutCountry[]): PublicPage[] {
  return countries.map((c) => ({
    path: `/payouts/${c.slug}`,
    title: `Send money to ${c.name}`,
    summary: `Business payouts to ${c.name} in ${c.currency} by ${c.rails.map((r) => r.label.toLowerCase()).join(" and ")}.`,
    section: "Payouts" as const,
  }));
}
