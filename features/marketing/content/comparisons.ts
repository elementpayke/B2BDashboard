import type { FaqEntry } from "../jsonLd";

/**
 * Comparison pages (/mboka-vs-…), built from one data file so every page has
 * the same rows and the same evidence rule: a competitor cell is only what
 * their public pages say, "Not listed" when we could not find it, and each
 * page carries its sources and the date they were checked. Update `checked`
 * and the cells together.
 */
export type ComparisonRow = { feature: string; mboka: string; them: string };

export type Comparison = {
  slug: string;
  /** Competitor name as they write it. */
  name: string;
  title: string;
  description: string;
  /** 40–60 word direct answer. */
  quickAnswer: string;
  /** What the competitor is built for, stated fairly. */
  theirFocus: string;
  rows: ComparisonRow[];
  chooseMboka: string[];
  chooseThem: string[];
  faq: FaqEntry[];
  sources: { label: string; url: string }[];
  /** Month the competitor facts were last checked. */
  checked: string;
};

const MBOKA = {
  localAccounts: "Yes: KES, NGN, GHS and more, in your company's name",
  noEntity: "No local company needed",
  global: "USD, EUR, GBP, CAD, AED, MXN",
  momo: "Yes, usually within seconds",
  cards: "USD virtual cards, per team or vendor",
  bulk: "Yes, from one file",
  stable: "USDC and USDT",
  who: "Registered businesses only",
};

const row = (feature: string, mboka: string, them: string): ComparisonRow => ({ feature, mboka, them });

export const COMPARISONS: Comparison[] = [
  {
    slug: "mboka-vs-wise-business",
    name: "Wise Business",
    title: "Mboka vs Wise Business for companies in emerging markets",
    description:
      "Mboka vs Wise Business: local KES and NGN accounts without a local company, mobile money payouts, USD cards and stablecoins, compared feature by feature.",
    quickAnswer:
      "Wise Business is built around low-cost international transfers and local account details in major currencies. Mboka adds local accounts in emerging-market currencies such as KES and NGN in your company's name, with no local company needed, plus direct mobile money payouts, USD virtual cards and stablecoin balances.",
    theirFocus: "Low-cost FX transfers and account details in major currencies.",
    rows: [
      row("Local account details in KES, NGN, GHS", MBOKA.localAccounts, "Not listed"),
      row("Local company required for local accounts", MBOKA.noEntity, "Account details depend on where the business is registered"),
      row("Account details in major currencies", MBOKA.global, "9+ currencies, including USD, EUR, GBP, CAD"),
      row("Payouts to M-Pesa and mobile money", MBOKA.momo, "Yes"),
      row("Cards", MBOKA.cards, "Debit cards, availability varies by country"),
      row("Bulk payouts", MBOKA.bulk, "Batch payments"),
      row("Stablecoins", MBOKA.stable, "Not listed"),
      row("Who it serves", MBOKA.who, "Personal and business"),
    ],
    chooseMboka: [
      "You collect from customers in Kenya, Nigeria or Ghana and want a local account in your company's name",
      "You pay staff or suppliers on mobile money",
      "You hold or settle in USDC or USDT",
    ],
    chooseThem: [
      "Most of your payments are between major currencies such as USD, EUR and GBP",
      "You also want a personal account with the same provider",
    ],
    faq: [
      {
        question: "Is Mboka an alternative to Wise Business?",
        answer:
          "Yes, for companies that earn or spend in emerging-market currencies. Mboka gives a business local accounts in currencies such as KES and NGN in its own name, with no local company needed, alongside USD, EUR and GBP accounts, mobile money payouts and USD virtual cards.",
      },
      {
        question: "Can I use Mboka and Wise Business together?",
        answer:
          "Yes. Opening a Mboka account does not affect accounts you hold elsewhere. Some companies keep Wise for transfers between major currencies and use Mboka to collect and pay in local currencies and on mobile money.",
      },
    ],
    sources: [
      { label: "Wise Business: get paid", url: "https://wise.com/gb/business/get-paid" },
      { label: "Wise Business: multi-currency account", url: "https://wise.com/gb/business/multi-currency-banking" },
    ],
    checked: "December 2026",
  },
  {
    slug: "mboka-vs-grey",
    name: "Grey Business",
    title: "Mboka vs Grey Business: accounts, payouts and cards",
    description:
      "Mboka vs Grey Business: local-currency accounts in your company's name, mobile money payouts, USD cards and USDT, compared feature by feature.",
    quickAnswer:
      "Grey Business offers USD accounts and USDC to businesses and individuals. Mboka gives registered businesses accounts in 30 currencies, including local accounts in KES and NGN with no local company needed, plus mobile money payouts, bulk payouts, USD virtual cards and both USDC and USDT.",
    theirFocus: "USD accounts and USDC for freelancers and businesses.",
    rows: [
      row("Local account details in KES, NGN, GHS", MBOKA.localAccounts, "No"),
      row("Account currencies", "30 currencies", "USD only"),
      row("Payouts to M-Pesa and mobile money", MBOKA.momo, "Not listed"),
      row("Cards", MBOKA.cards, "Yes"),
      row("Bulk payouts", MBOKA.bulk, "Yes"),
      row("Stablecoins", MBOKA.stable, "USDC only"),
      row("Who it serves", MBOKA.who, "Personal and business"),
    ],
    chooseMboka: [
      "You need accounts in more than US dollars",
      "You collect in local currency or pay out on mobile money",
      "You settle in USDT as well as USDC",
    ],
    chooseThem: ["You only need a USD account", "You want a personal account with the same provider"],
    faq: [
      {
        question: "How is Mboka different from Grey Business?",
        answer:
          "Grey Business centres on a USD account and USDC. Mboka is for registered companies that need several currencies: local accounts such as KES and NGN in the company's name, USD, EUR and GBP accounts, mobile money and bank payouts in 30+ countries, and USD virtual cards.",
      },
    ],
    sources: [],
    checked: "November 2026",
  },
  {
    slug: "mboka-vs-verto",
    name: "Verto",
    title: "Mboka vs Verto: business accounts and FX",
    description:
      "Mboka vs Verto: local-currency accounts, mobile money payouts, USD cards and stablecoins for operating companies, compared feature by feature.",
    quickAnswer:
      "Verto is built for enterprise FX and treasury across 50+ currencies. Mboka is for operating companies that also need local accounts in currencies such as KES and NGN in their own name, direct mobile money payouts, USD virtual cards and stablecoin balances in the same dashboard.",
    theirFocus: "Enterprise FX and treasury.",
    rows: [
      row("Local account details in KES, NGN, GHS", MBOKA.localAccounts, "Not listed"),
      row("Account currencies", "30 currencies", "50+ currencies"),
      row("Payouts to M-Pesa and mobile money", MBOKA.momo, "Not listed"),
      row("Cards", MBOKA.cards, "Corporate cards"),
      row("Bulk payouts", MBOKA.bulk, "Yes"),
      row("Stablecoins", MBOKA.stable, "Not listed"),
      row("Who it serves", MBOKA.who, "Businesses"),
    ],
    chooseMboka: [
      "You pay people on mobile money as well as by bank",
      "You want local collection accounts without a local company",
      "You hold USDC or USDT",
    ],
    chooseThem: ["Your main need is large FX conversions across many currency pairs"],
    faq: [
      {
        question: "Is Mboka or Verto better for paying suppliers and staff in Kenya or Nigeria?",
        answer:
          "It depends on how they are paid. Mboka pays to M-Pesa and other mobile money wallets as well as bank accounts, and shows the fee and rate before you confirm. If you mainly convert large amounts between currencies, compare each provider's quote for the same amount.",
      },
    ],
    sources: [],
    checked: "November 2026",
  },
  {
    slug: "mboka-vs-mercury",
    name: "Mercury",
    title: "Mboka vs Mercury for companies outside the US",
    description:
      "Mboka vs Mercury: Mercury needs a US-formed company. Mboka opens local and global business accounts for companies registered elsewhere, with no local entity.",
    quickAnswer:
      "Mercury offers US business banking to companies formed and registered in the United States. Mboka is for companies registered elsewhere: it opens USD, EUR and GBP accounts and local accounts such as KES and NGN in your company's name, with no US or local entity needed.",
    theirFocus: "US banking for startups formed in the United States.",
    rows: [
      row("Company must be formed in the US", "No", "Yes"),
      row("Local account details in KES, NGN, GHS", MBOKA.localAccounts, "Not listed"),
      row("USD account", "Yes, with US details", "Yes"),
      row("Payouts to M-Pesa and mobile money", MBOKA.momo, "Not listed"),
      row("Cards", MBOKA.cards, "Debit and credit cards"),
      row("Stablecoins", MBOKA.stable, "Not listed"),
    ],
    chooseMboka: [
      "Your company is registered outside the United States",
      "You collect or pay in emerging-market currencies",
    ],
    chooseThem: ["You have a US-formed company and mainly operate in US dollars"],
    faq: [
      {
        question: "Can a company registered outside the US open a Mercury account?",
        answer:
          "Mercury's eligibility page says the company must be formed and registered in the United States or a US territory, although founders can live abroad. A company registered elsewhere can open a USD account with Mboka instead, without forming a US entity.",
      },
    ],
    sources: [
      {
        label: "Mercury: eligibility and requirements",
        url: "https://support.mercury.com/hc/en-us/articles/28770467511060",
      },
    ],
    checked: "December 2026",
  },
  {
    slug: "mboka-vs-traditional-banks",
    name: "a traditional bank",
    title: "Mboka vs a traditional bank for a local business account",
    description:
      "Opening a local business account at a bank usually means registering a local company first. See how Mboka compares for local accounts, FX and cross-border payments.",
    quickAnswer:
      "A commercial bank will usually open a local business account only for a company registered in that country, which can take months to set up. Mboka opens local accounts such as KES and NGN in your existing company's name: verification usually takes 2 to 3 business days, then account details are ready in minutes.",
    theirFocus: "Full-service banking for companies registered in the country.",
    rows: [
      row("Local company required", MBOKA.noEntity, "Usually yes"),
      row("How you apply", "Online", "Often in person at a branch"),
      row("Time to account details", "2 to 3 business days review, then minutes", "Varies by bank; longer if you must register a company first"),
      row("Cross-border payments", "Mobile money and bank payouts in 30+ countries", "International wire (SWIFT)"),
      row("Fees shown before you confirm", "Yes, on every quote", "Varies by bank"),
      row("Loans and overdrafts", "No", "Yes"),
    ],
    chooseMboka: [
      "You want to collect and pay in a country where you have no registered company",
      "You pay people on mobile money",
      "You want the rate and fee locked before each payment",
    ],
    chooseThem: [
      "You need credit, cash handling or cheques",
      "You already have a registered local company and a branch relationship",
    ],
    faq: [
      {
        question: "Can I open a local business bank account without registering a local company?",
        answer:
          "At most commercial banks, no: they ask for local company registration documents. With Mboka a company registered in another country can open local accounts, including KES and NGN, in its own name. Mboka is not a bank; accounts are held with licensed partner institutions.",
      },
    ],
    sources: [],
    checked: "December 2026",
  },
];

export function findComparison(slug: string): Comparison | undefined {
  return COMPARISONS.find((c) => c.slug === slug);
}
