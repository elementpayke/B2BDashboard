/** Crawlable links from the landing page into the public SEO pages. */
export const LANDING_FOOTER_LINKS = [
  { label: "Business accounts", href: "/accounts" },
  { label: "USD account", href: "/accounts/usd" },
  { label: "EUR account", href: "/accounts/eur" },
  { label: "KES account", href: "/accounts/kes" },
  { label: "NGN account", href: "/accounts/ngn" },
  { label: "Payout countries", href: "/payouts" },
  { label: "Use cases", href: "/use-cases" },
  { label: "Pay contractors abroad", href: "/use-cases/pay-contractors-abroad" },
  { label: "Pay suppliers with stablecoins", href: "/use-cases/pay-suppliers-with-stablecoins" },
  { label: "Get paid from abroad", href: "/use-cases/get-paid-from-abroad" },
  { label: "Compare Mboka", href: "/compare" },
  {
    label: "Open a local account without a local company",
    href: "/blog/open-local-business-account-without-local-company",
  },
] as const;
