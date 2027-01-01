import type { FaqEntry } from "../jsonLd";

/**
 * Blog articles (/blog/<slug>). Slugs match the cards on the /blog design
 * page, so a card becomes a link once its article exists here. Every figure
 * must already be stated on the pricing, help or accounts pages.
 */
export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  category: string;
  /** ISO date. */
  published: string;
  /** 40–60 word direct answer shown under the title. */
  quickAnswer: string;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
  faq: FaqEntry[];
  related: { label: string; href: string }[];
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "open-local-business-account-without-local-company",
    title: "How to open a local business account without registering a local company",
    description:
      "How a company registered in one country can open a KES, NGN or other local business account abroad without setting up a subsidiary, and what to check first.",
    category: "Accounts",
    published: "2026-12-14",
    quickAnswer:
      "A commercial bank usually opens a local account only for a company registered in that country. A business account provider such as Mboka can open local accounts, including KES and NGN, in your existing company's name: you apply online once, pass business verification, and receive local account details without a subsidiary.",
    sections: [
      {
        heading: "Why banks ask for a local company",
        paragraphs: [
          "A bank opens an account for a legal entity it can identify under local rules, so its checklist is built around local registration documents, a local tax number and often a visit to a branch.",
          "For a company expanding into a new market that means registering a subsidiary first. Legal setup, directors, tax registration and the bank's own review can add up to months before the first customer payment is collected.",
        ],
      },
      {
        heading: "What the alternative looks like",
        paragraphs: [
          "With Mboka, the account holder is the company you already have. You apply online, Mboka verifies the business and its directors, and each currency you add gets its own account in your company's name.",
          "Local bank details are available today in KES, NGN, GHS, AED, MXN, GBP and CAD, alongside USD and EUR. Customers in those countries pay you by domestic transfer, as they would pay a local supplier.",
        ],
      },
      {
        heading: "What you need to apply",
        paragraphs: ["Mboka is for registered businesses, not personal use. A complete application has:"],
        bullets: [
          "Certificate of incorporation",
          "Memorandum and articles of association",
          "Proof of business address from the last 3 months",
          "ID and proof of address for each director",
        ],
      },
      {
        heading: "How long it takes and what it costs",
        paragraphs: [
          "A complete application is usually reviewed within 2 to 3 business days. Once you are approved, account details are ready within minutes.",
          "Opening an account is free. The monthly account fee is set per currency (e.g. $2 a month for USD) and charged by our banking partner. Receiving a local transfer is free, payouts cost 0.20% with a $0.50 minimum, and a 0.50% FX margin applies when a payment changes currency. Each fee is shown on the quote before you confirm.",
        ],
      },
      {
        heading: "What to check before you rely on it",
        paragraphs: [
          "A local account is not the same as a local tax registration. Selling into a country can create tax or licensing duties there whether or not you have a subsidiary, so ask your adviser about the market you are entering.",
          "Mboka is a financial technology product, not a bank. Accounts are held with licensed partner institutions, and it does not offer loans or overdrafts.",
        ],
      },
    ],
    faq: [
      {
        question: "Can a foreign company open a KES or NGN business account?",
        answer:
          "Yes. With Mboka, a company registered outside Kenya or Nigeria can open KES and NGN accounts in its own name without incorporating locally. Verification of a complete application usually takes 2 to 3 business days, and account details are ready within minutes of approval.",
      },
      {
        question: "Do I still need a subsidiary to trade in the country?",
        answer:
          "Not to collect and make payments through the account. Whether your activity needs a local registration for tax or licensing is a separate question that depends on the country and what you sell, so check with a local adviser.",
      },
    ],
    related: [
      { label: "KES business account", href: "/accounts/kes" },
      { label: "NGN business account", href: "/accounts/ngn" },
      { label: "Mboka vs a traditional bank", href: "/mboka-vs-traditional-banks" },
    ],
  },
  {
    slug: "kyb-documents-business-account",
    title: "KYB documents: what your business needs to open an account",
    description:
      "The documents business verification (KYB) asks for, why each one is needed, and how to get a business account application approved faster.",
    category: "Compliance",
    published: "2026-12-14",
    quickAnswer:
      "KYB, or Know Your Business, is the check a provider runs before a company can move money. Mboka asks for a certificate of incorporation, memorandum and articles, proof of business address from the last 3 months, and ID plus proof of address for each director. Complete applications are usually reviewed in 2 to 3 business days.",
    sections: [
      {
        heading: "What KYB is for",
        paragraphs: [
          "Before a provider holds or moves money for a company it has to know the company exists, who controls it and who benefits from it. That is KYB. The same check on an individual is called KYC, and directors and owners go through it as part of a business application.",
        ],
      },
      {
        heading: "The documents",
        paragraphs: ["Mboka's application is online. It asks for:"],
        bullets: [
          "Certificate of incorporation: proves the company is registered",
          "Memorandum and articles of association: show how the company is governed",
          "Proof of business address dated within the last 3 months",
          "ID and proof of address for each director",
        ],
      },
      {
        heading: "Country-specific documents",
        paragraphs: [
          "Requirements vary slightly by country. A Kenyan limited company, for example, provides its certificate of incorporation, CR12 and KRA PIN certificate. A Nigerian company provides its CAC certificate and status report, directors' IDs, TIN and proof of address.",
        ],
      },
      {
        heading: "How to get approved faster",
        paragraphs: ["Most delays come from documents that are incomplete or do not match each other."],
        bullets: [
          "Use the registered business name exactly as it appears on the certificate",
          "Upload full, uncropped documents that are easy to read",
          "Check that the address proof is recent and shows the business name",
          "Include every director, not only the person applying",
        ],
      },
    ],
    faq: [
      {
        question: "How long does KYB take?",
        answer:
          "At Mboka, most complete applications are reviewed within 2 to 3 business days. Once the business is approved, account details for each currency are ready within minutes.",
      },
      {
        question: "Can I apply with a Gmail address?",
        answer: "Yes. You can sign up with any email address, including Gmail. Verification is based on your company documents, not your email domain.",
      },
    ],
    related: [
      { label: "Business accounts", href: "/business-accounts" },
      { label: "Security and compliance", href: "/security-and-compliance" },
      { label: "Help centre", href: "/help" },
    ],
  },
  {
    slug: "fx-margin-explained",
    title: "FX margin explained: the real cost of a conversion",
    description:
      "What an FX margin is, how it differs from a fee, and how to compare currency conversion quotes using the effective rate.",
    category: "Payments",
    published: "2026-12-14",
    quickAnswer:
      "An FX margin is the difference between the mid-market exchange rate and the rate you are given. It is a cost even when no fee is shown. To compare providers, ignore the labels and compare how much the recipient receives for the same amount sent, at the same moment.",
    sections: [
      {
        heading: "Margin and fee are two different charges",
        paragraphs: [
          "A fee is a charge added on top of a payment, either fixed or a percentage. A margin is built into the exchange rate itself: the provider converts your money at a rate slightly worse than the mid-market rate and keeps the difference.",
          "A quote can advertise no fee and still cost more than one with a visible fee, because the margin is larger.",
        ],
      },
      {
        heading: "How to compare two quotes",
        paragraphs: [
          "Ask each provider the same question: if I send this exact amount now, how much arrives? The amount received already includes every fee and the margin, so it is the only number you need. Dividing the amount received by the amount sent gives the effective rate.",
        ],
      },
      {
        heading: "How Mboka shows it",
        paragraphs: [
          "Mboka charges a 0.50% FX margin when a payment or conversion changes currency, and 0.20% per payout with a $0.50 minimum. Both appear on the quote before you confirm, and the quote is locked for 30 seconds while you review it.",
        ],
      },
    ],
    faq: [
      {
        question: "What is the mid-market rate?",
        answer:
          "The mid-market rate is the midpoint between the prices at which a currency is being bought and sold on the market. It is the reference rate you see on rate websites, and providers usually add a margin to it.",
      },
    ],
    related: [
      { label: "Pricing", href: "/pricing" },
      { label: "Indicative exchange rates", href: "/exchange-rates" },
      { label: "Glossary", href: "/glossary" },
    ],
  },
];

export function findBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p.slug === slug);
}
