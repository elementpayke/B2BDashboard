import type { FaqEntry } from "../jsonLd";

/**
 * Use-case pages, chosen from real search demand (Search Console, Nov 2026)
 * and limited to what Mboka verifiably does. Coverage-dependent facts
 * (countries, providers) are never written here — pages link to /payouts,
 * which is built from the live catalog.
 */
export type UseCase = {
  slug: string;
  title: string;
  description: string;
  /** Search / share title and description when they differ from the page copy. */
  seo?: { title: string; description: string };
  quickAnswer: string;
  steps: { title: string; body: string }[];
  related: { label: string; href: string }[];
  faq: FaqEntry[];
};

export const USE_CASES: UseCase[] = [
  {
    slug: "pay-contractors-abroad",
    title: "Pay contractors in emerging markets",
    seo: {
      title: "Pay contractors abroad on mobile money or bank",
      description:
        "Pay contractors and freelancers in 30+ countries to mobile money and bank accounts from one Mboka business account, with the fee and rate shown before you confirm.",
    },
    description:
      "Pay contractors and freelancers across emerging markets to mobile money and bank accounts from one Mboka business account, with the fee and rate shown before you confirm.",
    quickAnswer:
      "With Mboka, a business pays contractors in emerging markets straight to their mobile money wallet or bank account from one balance, seeing the quote before each payment is sent.",
    steps: [
      { title: "Fund your balance", body: "Receive into your USD or EUR account details, or deposit stablecoins." },
      { title: "Add the contractor", body: "Choose their country, then mobile money or bank, and enter their details once." },
      { title: "Review and send", body: "Check the quote, confirm, and follow the payment until it lands." },
    ],
    related: [
      { label: "Countries you can pay out to", href: "/payouts" },
      { label: "USD business account", href: "/accounts/usd" },
    ],
    faq: [
      {
        question: "What is the best way to pay contractors in emerging markets?",
        answer:
          "Paying to the rail the contractor already uses — usually mobile money, otherwise a local bank account — avoids wire fees and delays. Mboka pays both from one business balance and shows the quote before you send.",
      },
      {
        question: "How fast do contractor payments arrive?",
        answer:
          "Mobile money payouts usually arrive in seconds; bank payouts usually arrive within one business day. Each payment's status is tracked in the dashboard.",
      },
    ],
  },
  {
    slug: "pay-suppliers-with-stablecoins",
    title: "Pay overseas suppliers with stablecoins",
    description:
      "Pay suppliers abroad in USDC or USDT from your Mboka business account, on the chain your supplier uses, and keep a record of every payment.",
    quickAnswer:
      "Mboka lets a business pay overseas suppliers in USDC on Base, Polygon, Ethereum, Optimism, Arbitrum or Stellar, or in USDT on Base or Polygon, from its business balance.",
    steps: [
      { title: "Hold stablecoins", body: "Deposit USDC or USDT, or convert from your USD or EUR balance." },
      { title: "Enter the supplier's wallet", body: "Pick the stablecoin and chain your supplier accepts and paste their address." },
      { title: "Send and keep the record", body: "Confirm the amount; the payment stays in your activity." },
    ],
    related: [
      { label: "USD business account", href: "/accounts/usd" },
      { label: "EUR business account", href: "/accounts/eur" },
    ],
    faq: [
      {
        question: "Which stablecoins and chains can I pay suppliers on?",
        answer:
          "USDC on Base, Polygon, Ethereum, Optimism, Arbitrum and Stellar, and USDT on Base and Polygon. The minimum send is 1.00.",
      },
      {
        question: "Can I pay a supplier in stablecoins from a dollar balance?",
        answer:
          "Yes. Convert your USD or EUR balance to USDC in Mboka, then send it to your supplier's wallet.",
      },
    ],
  },
  {
    slug: "get-paid-from-abroad",
    title: "Get paid by customers abroad",
    description:
      "Give overseas customers your own USD or EUR account details, send open-banking or Interac payment requests, and receive stablecoins — all into one Mboka business account.",
    quickAnswer:
      "Mboka lets a business get paid from abroad through its own USD and EUR account details, open-banking payment requests in EUR and GBP, Interac requests in CAD, and stablecoin deposits.",
    steps: [
      { title: "Open your accounts", body: "Pass verification and open USD and EUR account details (GBP and CAD where eligible)." },
      { title: "Share or request", body: "Send customers your account details, or a payment request they approve in their banking app." },
      { title: "Hold or convert", body: "Keep the money in that currency or convert it when you choose." },
    ],
    related: [
      { label: "USD account", href: "/accounts/usd" },
      { label: "EUR account", href: "/accounts/eur" },
      { label: "GBP account", href: "/accounts/gbp" },
      { label: "CAD account with Interac", href: "/accounts/cad" },
    ],
    faq: [
      {
        question: "How can a business in an emerging market receive payments from US or European customers?",
        answer:
          "Open USD and EUR account details with Mboka and share them with your customers; they pay by ordinary bank transfer and the money lands in your Mboka balance.",
      },
      {
        question: "Can customers pay in stablecoins instead?",
        answer:
          "Yes. Customers can send USDC on Base, Polygon or Stellar, USDT on Base or Polygon, or EURC on Stellar to your Mboka deposit address.",
      },
    ],
  },
];

export function findUseCase(slug: string): UseCase | undefined {
  return USE_CASES.find((u) => u.slug === slug);
}
