import type { FaqEntry } from "../jsonLd";

/**
 * Account currencies Mboka can stand behind on a public page. Every claim
 * here traces to the dashboard/backend contract — keep it that way:
 *  - USD, EUR: bank account details (lib/services/depositAccounts.ts
 *    SUPPORTED_IBAN_CURRENCIES; docs/api-contract.md "EUR and USD only").
 *  - GBP: issued only when the backend's eligibility response lists it for
 *    the business (depositAccounts.ts), so the copy says "where eligible".
 *  - CAD: Interac funding and Interac sends (docs/api-contract.md, Interac).
 * Don't add a currency until the product issues it.
 */
export type AccountCurrency = {
  slug: string;
  code: string;
  name: string;
  /** Lowercase ISO 3166-1 alpha-2 for the flag. */
  iso: string;
  title: string;
  description: string;
  /** Direct one-sentence answer, quotable on its own. */
  quickAnswer: string;
  receive: string[];
  use: string[];
  availability: string;
  faq: FaqEntry[];
};

const KYB_NOTE = "Available once your business passes verification (KYB).";

export const ACCOUNT_CURRENCIES: AccountCurrency[] = [
  {
    slug: "usd",
    code: "USD",
    name: "US dollar",
    iso: "us",
    title: "USD business account with your own account details",
    description:
      "Get your own USD account details with Mboka, receive dollar payments by bank transfer, spend with USD virtual cards and convert to stablecoins.",
    quickAnswer:
      "Mboka gives verified businesses their own USD account details, so customers and partners abroad can pay you by bank transfer into a dollar balance you control.",
    receive: [
      "Bank transfers into your own USD account details",
      "Stablecoins (USDC, USDT) you convert into your dollar balance",
    ],
    use: [
      "Spend online with USD virtual cards that draw on your USD balance",
      "Convert between USD, EUR and stablecoins when you choose",
    ],
    availability: KYB_NOTE,
    faq: [
      {
        question: "Can a business outside the US get a USD account?",
        answer:
          "Mboka issues USD account details to businesses that pass its verification, so you can receive US dollar bank transfers into your own balance. Eligibility is confirmed during onboarding.",
      },
      {
        question: "What can I do with the USD balance?",
        answer:
          "You can hold it, spend it with USD virtual cards, and convert it to EUR or stablecoins when you choose.",
      },
    ],
  },
  {
    slug: "eur",
    code: "EUR",
    name: "Euro",
    iso: "eu",
    title: "EUR business account with IBAN details",
    description:
      "Receive euro payments into your own EUR account details with Mboka, collect by open-banking payment request and convert to USD or stablecoins.",
    quickAnswer:
      "Mboka gives verified businesses their own EUR account details, so European customers can pay you by bank transfer or by an open-banking payment request.",
    receive: [
      "Bank transfers into your own EUR account details",
      "Open-banking payment requests you send to customers",
    ],
    use: [
      "Hold euros alongside your other balances",
      "Convert between EUR, USD and stablecoins when you choose",
    ],
    availability: KYB_NOTE,
    faq: [
      {
        question: "Can my customers in Europe pay me in euros?",
        answer:
          "Yes. Share your Mboka EUR account details for a bank transfer, or send an open-banking payment request your customer approves in their own banking app.",
      },
      {
        question: "Can I convert euros to dollars?",
        answer:
          "Yes. Mboka converts EUR to USD through USDC in two steps and shows you the quote before you confirm.",
      },
    ],
  },
  {
    slug: "gbp",
    code: "GBP",
    name: "British pound",
    iso: "gb",
    title: "GBP business account for receiving UK payments",
    description:
      "Where your business is eligible, Mboka issues GBP account details so UK customers can pay you by bank transfer or open-banking payment request.",
    quickAnswer:
      "Where your business is eligible, Mboka issues GBP account details so UK customers and partners can pay you in pounds by bank transfer.",
    receive: [
      "Bank transfers into your own GBP account details",
      "Open-banking payment requests you send to customers",
    ],
    use: [
      "Hold pounds alongside your USD and EUR balances",
      "Convert to USD, EUR or stablecoins when you choose",
    ],
    availability: `GBP accounts depend on eligibility, which Mboka checks for your business during onboarding. ${KYB_NOTE}`,
    faq: [
      {
        question: "Does every business get a GBP account?",
        answer:
          "No. GBP account details are offered where your business is eligible; Mboka shows whether you can open one when you set up your accounts.",
      },
    ],
  },
  {
    slug: "cad",
    code: "CAD",
    name: "Canadian dollar",
    iso: "ca",
    title: "CAD business account with Interac",
    description:
      "Hold Canadian dollars with Mboka, collect with Interac payment requests and send Interac e-Transfers to an email address.",
    quickAnswer:
      "Mboka's CAD account lets eligible businesses collect Canadian dollars with Interac payment requests and send Interac e-Transfers to an email address.",
    receive: ["Interac payment requests of up to CAD 25,000 each"],
    use: [
      "Send Interac e-Transfers to an email address",
      "Hold Canadian dollars alongside your other balances",
    ],
    availability: `Interac is offered where your business is eligible. ${KYB_NOTE}`,
    faq: [
      {
        question: "How do I collect Canadian dollars?",
        answer:
          "Send an Interac payment request from your CAD account; your customer approves it in their Canadian banking app and the money lands in your Mboka CAD balance.",
      },
    ],
  },
];

export function accountBySlug(slug: string): AccountCurrency | undefined {
  return ACCOUNT_CURRENCIES.find((a) => a.slug === slug);
}
