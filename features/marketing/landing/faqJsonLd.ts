import type { JsonLdObject } from "../jsonLd";

/** FAQPage structured data for the homepage FAQ, as written in the Mboka site design. */
export const HOME_FAQ_JSON_LD: JsonLdObject = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": "https://www.mboka.finance/#faq",
  "url": "https://www.mboka.finance/",
  "name": "Mboka: questions and answers",
  "inLanguage": "en",
  "dateModified": "2026-12-14",
  "isPartOf": {
    "@id": "https://www.mboka.finance/#website"
  },
  "mainEntity": [
    {
      "@type": "Question",
      "name": "What is Mboka?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Mboka is a business account for operating companies. It gives a verified business local accounts in KES, NGN and other emerging-market currencies in its own name, with no local company needed, alongside USD, EUR and GBP accounts, USD virtual cards, and payouts to mobile money and bank accounts in 30+ countries. Mboka is a product of ElementPay, a financial technology company, not a bank."
      }
    },
    {
      "@type": "Question",
      "name": "Who can open an account?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Businesses from any non-sanctioned country can apply. Mboka is for registered businesses, not personal use. You need a certificate of incorporation, memorandum and articles, proof of business address from the last 3 months, and ID plus proof of address for each director. You can sign up with any email address, including Gmail."
      }
    },
    {
      "@type": "Question",
      "name": "Can I open a KES or NGN business account without a local company?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes. A company registered abroad can open local accounts with Mboka, including KES and NGN, without setting up a local subsidiary. You apply online once, we verify your business and its directors, usually within 2 to 3 business days, and account details in your company's name are ready within minutes of approval."
      }
    },
    {
      "@type": "Question",
      "name": "Which countries and currencies are supported?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Pay and get paid by mobile money and bank transfer in Kenya, Nigeria, South Africa, Tanzania, Uganda, Rwanda, Zambia, Malawi, Botswana, DR Congo, Benin, Burkina Faso, Côte d'Ivoire, Mali, Senegal, Togo, Cameroon, Chad, Congo-Brazzaville and Gabon. Hold accounts in your business's name in 30 currencies and convert between them. USD, EUR, GBP, CAD, AED, MXN, KES, NGN and GHS come with local bank details, and you don't need a local company to open them."
      }
    },
    {
      "@type": "Question",
      "name": "How long does onboarding take?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Apply online with your business details and documents. We verify the business and each director before money can move. Once you are approved, your account details appear in your dashboard and you can start collecting and paying out. Review usually takes 2 to 3 business days, and your account details are ready within minutes of approval. Complete documents make it faster."
      }
    },
    {
      "@type": "Question",
      "name": "How do I receive M-Pesa payments?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Share your Mboka collection details with your customers. They pay from M-Pesa and the money lands in your balance, usually within seconds. You can hold it, convert it to USD or another currency at a locked quote, or pay it out to mobile money and bank accounts."
      }
    },
    {
      "@type": "Question",
      "name": "What does it cost?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Each currency account has a small monthly maintenance fee, for example $2 a month for a USD account, charged by our banking partner. No subscription. Transfer fees are shown on every quote before you pay. Currency conversion is built into the quoted rate, which is locked while you review. Every fee is shown on the review screen before you confirm, and that is what you pay."
      }
    },
    {
      "@type": "Question",
      "name": "How are my funds protected?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Mboka is a product of ElementPay. Your money is held with regulated banking and payment partners, in accounts tied to your business. Every business and director is verified before money can move, all data is encrypted, and each team member gets a role with its own permissions."
      }
    },
    {
      "@type": "Question",
      "name": "Can I pay suppliers in China or Europe?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes. Pay suppliers in China by bank transfer in CNY from a CNY account, or in USD over SWIFT. The CNY can come from your USD balance: it is converted into CNY first, and the rate and every fee are shown before you confirm. Pay European suppliers from your EUR account and suppliers in other markets from your USD or GBP account."
      }
    },
    {
      "@type": "Question",
      "name": "Do you support USDT and USDC and how do I cash out?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes. You can receive USDT on Tron, Ethereum and Stellar, and USDC on Base, Solana and Stellar. Keep dollars on-chain, send them to another wallet, or convert them and cash out to a local account such as KES or NGN in seconds. The rate and fee are shown before you confirm."
      }
    }
  ]
};
