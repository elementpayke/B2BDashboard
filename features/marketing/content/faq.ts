import type { FaqEntry } from "../jsonLd";

/**
 * Landing-page FAQ. Questions mirror real searches that show Mboka/ElementPay
 * near the top without a click (Search Console, Nov 2026); answers lead with
 * a direct sentence and only state what the product verifiably does.
 */
export const LANDING_FAQ: FaqEntry[] = [
  {
    question: "What is Mboka?",
    answer:
      "Mboka is a business account for operating companies: local accounts in KES, NGN and other emerging-market currencies with no local company needed, USD, EUR and GBP accounts, USD virtual cards, and payouts to mobile money and bank accounts in 30+ countries. It is a product of ElementPay, a financial technology company, not a bank.",
  },
  {
    question: "Where can a business outside the US open a USD business account?",
    answer:
      "Mboka issues USD account details to businesses that pass its verification, so you can receive dollar bank transfers into your own balance and spend it with USD virtual cards.",
  },
  {
    question: "What is the best way to pay contractors abroad?",
    answer:
      "Pay them on the rail they already use — mobile money or a local bank account. Mboka pays both from one business balance and shows the quote before you send; mobile money usually arrives in seconds.",
  },
  {
    question: "Which countries can Mboka pay out to?",
    answer:
      "Mboka pays out to mobile money and bank accounts in the countries on its Payouts page, which is updated from live coverage rather than a fixed list.",
  },
  {
    question: "Which stablecoins does Mboka support?",
    answer:
      "USDC on Base, Polygon and Stellar, USDT on Base and Polygon, and EURC on Stellar. You can hold them, send them, or convert them to and from USD and EUR.",
  },
  {
    question: "Can I pay overseas suppliers with stablecoins?",
    answer:
      "Yes. Send USDC on Base, Polygon, Ethereum, Optimism, Arbitrum or Stellar, or USDT on Base or Polygon, straight to your supplier's wallet from your Mboka balance.",
  },
  {
    question: "Does Mboka offer business cards?",
    answer:
      "Yes. Mboka issues USD virtual cards that spend from your USD balance, with limits you set per card and an instant freeze.",
  },
  {
    question: "How do I open a Mboka account?",
    answer:
      "Sign up as a limited company, sole trader or partnership, then complete business verification (KYB). Your accounts open once verification is approved.",
  },
  {
    question: "Does Mboka have an API?",
    answer:
      "Mboka is the business app. For API integrations — payouts, collections and stablecoin settlement in your own product — use ElementPay at elementpay.net.",
  },
];
