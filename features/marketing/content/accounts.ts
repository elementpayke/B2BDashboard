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
const NO_ENTITY_NOTE = "You do not need a local company to open this account.";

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
  {
    slug: "kes",
    code: "KES",
    name: "Kenyan shilling",
    iso: "ke",
    title: "KES business account in Kenya, no local company needed",
    description:
      "Open a KES business account with Mboka without registering a company in Kenya. Get a Kenyan account number in your company's name, collect from local customers and convert when you choose.",
    quickAnswer:
      "Mboka gives a verified business a KES account with a Kenyan account number in its own name, without registering a company in Kenya. Local customers pay by local bank transfer, and you hold, convert or pay out the balance.",
    receive: [
      "Local bank transfer into your own KES account details",
      "Conversions from your USD, EUR or GBP balance at a quote locked for 30 seconds",
    ],
    use: [
      "Pay staff, contractors and suppliers in Kenya to M-Pesa and bank accounts",
      "Convert to USD, EUR, GBP or stablecoins when the quote suits you",
    ],
    availability: `${NO_ENTITY_NOTE} ${KYB_NOTE}`,
    faq: [
      {
        question: "Can a foreign company open a KES business account in Kenya?",
        answer:
          "Yes. A company registered outside Kenya can open a KES account with Mboka without incorporating a Kenyan entity. You apply online once, and after your business is verified the account details appear in your dashboard in your company's name.",
      },
      {
        question: "How long does it take to get KES account details?",
        answer:
          "Verification of a complete application usually takes 2 to 3 business days. Once you are approved, your KES account details are ready within minutes and you can share them with customers straight away.",
      },
      {
        question: "What does a KES account cost?",
        answer:
          "Opening an account is free. The monthly account fee is set per currency (e.g. $2 a month for USD) and charged by our banking partner, receiving a local transfer is free, and a 0.50% FX margin applies when you convert. Every fee is shown on the quote before you confirm.",
      },
    ],
  },
  {
    slug: "ngn",
    code: "NGN",
    name: "Nigerian naira",
    iso: "ng",
    title: "NGN business account in Nigeria, no local company needed",
    description:
      "Open a NGN business account with Mboka without registering a company in Nigeria. Get a Nigerian account number in your company's name, collect from local customers and convert when you choose.",
    quickAnswer:
      "Mboka gives a verified business a NGN account with a Nigerian account number in its own name, without registering a company in Nigeria. Local customers pay by local bank transfer, and you hold, convert or pay out the balance.",
    receive: [
      "Local bank transfer into your own NGN account details",
      "Conversions from your USD, EUR or GBP balance at a quote locked for 30 seconds",
    ],
    use: [
      "Pay suppliers and staff in Nigeria by bank transfer to any NUBAN account",
      "Convert to USD, EUR, GBP or stablecoins when the quote suits you",
    ],
    availability: `${NO_ENTITY_NOTE} ${KYB_NOTE}`,
    faq: [
      {
        question: "Can a foreign company open a NGN business account in Nigeria?",
        answer:
          "Yes. A company registered outside Nigeria can open a NGN account with Mboka without incorporating a Nigerian entity. You apply online once, and after your business is verified the account details appear in your dashboard in your company's name.",
      },
      {
        question: "How long does it take to get NGN account details?",
        answer:
          "Verification of a complete application usually takes 2 to 3 business days. Once you are approved, your NGN account details are ready within minutes and you can share them with customers straight away.",
      },
      {
        question: "What does a NGN account cost?",
        answer:
          "Opening an account is free. The monthly account fee is set per currency (e.g. $2 a month for USD) and charged by our banking partner, receiving a local transfer is free, and a 0.50% FX margin applies when you convert. Every fee is shown on the quote before you confirm.",
      },
    ],
  },
  {
    slug: "ghs",
    code: "GHS",
    name: "Ghanaian cedi",
    iso: "gh",
    title: "GHS business account in Ghana, no local company needed",
    description:
      "Open a GHS business account with Mboka without registering a company in Ghana. Get a Ghanaian account number and bank code in your company's name, collect from local customers and convert when you choose.",
    quickAnswer:
      "Mboka gives a verified business a GHS account with a Ghanaian account number and bank code in its own name, without registering a company in Ghana. Local customers pay by local bank transfer, and you hold, convert or pay out the balance.",
    receive: [
      "Local bank transfer into your own GHS account details",
      "Conversions from your USD, EUR or GBP balance at a quote locked for 30 seconds",
    ],
    use: [
      "Hold cedis for suppliers and customers in Ghana",
      "Convert to USD, EUR, GBP or stablecoins when the quote suits you",
    ],
    availability: `${NO_ENTITY_NOTE} ${KYB_NOTE}`,
    faq: [
      {
        question: "Can a foreign company open a GHS business account in Ghana?",
        answer:
          "Yes. A company registered outside Ghana can open a GHS account with Mboka without incorporating a Ghanaian entity. You apply online once, and after your business is verified the account details appear in your dashboard in your company's name.",
      },
      {
        question: "How long does it take to get GHS account details?",
        answer:
          "Verification of a complete application usually takes 2 to 3 business days. Once you are approved, your GHS account details are ready within minutes and you can share them with customers straight away.",
      },
      {
        question: "What does a GHS account cost?",
        answer:
          "Opening an account is free. The monthly account fee is set per currency (e.g. $2 a month for USD) and charged by our banking partner, receiving a local transfer is free, and a 0.50% FX margin applies when you convert. Every fee is shown on the quote before you confirm.",
      },
    ],
  },
  {
    slug: "aed",
    code: "AED",
    name: "UAE dirham",
    iso: "ae",
    title: "AED business account in the UAE, no local company needed",
    description:
      "Open a AED business account with Mboka without registering a company in the UAE. Get a UAE account number and IBAN in your company's name, collect from local customers and convert when you choose.",
    quickAnswer:
      "Mboka gives a verified business a AED account with a UAE account number and IBAN in its own name, without registering a company in the UAE. Local customers pay by local bank transfer, and you hold, convert or pay out the balance.",
    receive: [
      "Local bank transfer into your own AED account details",
      "Conversions from your USD, EUR or GBP balance at a quote locked for 30 seconds",
    ],
    use: [
      "Hold dirhams for suppliers and customers in the UAE",
      "Convert to USD, EUR, GBP or stablecoins when the quote suits you",
    ],
    availability: `${NO_ENTITY_NOTE} ${KYB_NOTE}`,
    faq: [
      {
        question: "Can a foreign company open a AED business account in the UAE?",
        answer:
          "Yes. A company registered outside the UAE can open a AED account with Mboka without incorporating a UAE entity. You apply online once, and after your business is verified the account details appear in your dashboard in your company's name.",
      },
      {
        question: "How long does it take to get AED account details?",
        answer:
          "Verification of a complete application usually takes 2 to 3 business days. Once you are approved, your AED account details are ready within minutes and you can share them with customers straight away.",
      },
      {
        question: "What does a AED account cost?",
        answer:
          "Opening an account is free. The monthly account fee is set per currency (e.g. $2 a month for USD) and charged by our banking partner, receiving a local transfer is free, and a 0.50% FX margin applies when you convert. Every fee is shown on the quote before you confirm.",
      },
    ],
  },
  {
    slug: "mxn",
    code: "MXN",
    name: "Mexican peso",
    iso: "mx",
    title: "MXN business account in Mexico, no local company needed",
    description:
      "Open a MXN business account with Mboka without registering a company in Mexico. Get a CLABE number in your company's name, collect from local customers and convert when you choose.",
    quickAnswer:
      "Mboka gives a verified business a MXN account with a CLABE number in its own name, without registering a company in Mexico. Local customers pay by SPEI transfer, and you hold, convert or pay out the balance.",
    receive: [
      "SPEI transfer into your own MXN account details",
      "Conversions from your USD, EUR or GBP balance at a quote locked for 30 seconds",
    ],
    use: [
      "Hold pesos for suppliers and customers in Mexico",
      "Convert to USD, EUR, GBP or stablecoins when the quote suits you",
    ],
    availability: `${NO_ENTITY_NOTE} ${KYB_NOTE}`,
    faq: [
      {
        question: "Can a foreign company open a MXN business account in Mexico?",
        answer:
          "Yes. A company registered outside Mexico can open a MXN account with Mboka without incorporating a Mexican entity. You apply online once, and after your business is verified the account details appear in your dashboard in your company's name.",
      },
      {
        question: "How long does it take to get MXN account details?",
        answer:
          "Verification of a complete application usually takes 2 to 3 business days. Once you are approved, your MXN account details are ready within minutes and you can share them with customers straight away.",
      },
      {
        question: "What does a MXN account cost?",
        answer:
          "Opening an account is free. The monthly account fee is set per currency (e.g. $2 a month for USD) and charged by our banking partner, receiving a local transfer is free, and a 0.50% FX margin applies when you convert. Every fee is shown on the quote before you confirm.",
      },
    ],
  },
];

export function accountBySlug(slug: string): AccountCurrency | undefined {
  return ACCOUNT_CURRENCIES.find((a) => a.slug === slug);
}
