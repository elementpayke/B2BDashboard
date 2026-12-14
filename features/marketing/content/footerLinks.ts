/** Crawlable links from the landing page into the public SEO pages. */
export const LANDING_FOOTER_LINKS = [
  { label: "Business accounts", href: "/accounts" },
  { label: "USD account", href: "/accounts/usd" },
  { label: "EUR account", href: "/accounts/eur" },
  { label: "Payout countries", href: "/payouts" },
  { label: "Use cases", href: "/use-cases" },
  { label: "Pay contractors abroad", href: "/use-cases/pay-contractors-abroad" },
  { label: "Pay suppliers with stablecoins", href: "/use-cases/pay-suppliers-with-stablecoins" },
  { label: "Get paid from abroad", href: "/use-cases/get-paid-from-abroad" },
] as const;
