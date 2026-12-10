/**
 * Site header menus, copied word for word from the Mboka site design
 * (Claude Design project "ElementPay Dashboard preparation",
 * mboka-site/preview/index.html). Paths are the design's own, with
 * "x/index.html" served as "/x".
 *
 * Note: several of these pages are not built in this app yet and will 404
 * until they are (see MISSING in SiteHeader tests).
 */
export type HeaderLink = { label: string; description: string; href: string };
export type HeaderGroup = { heading?: string; links: HeaderLink[] };
export type HeaderMenu = { label: string; groups: HeaderGroup[] };

export const HEADER_MENUS: HeaderMenu[] = [
  {
    label: "Solutions",
    groups: [
      {
        heading: "Who we serve",
        links: [
          { label: "Creators and freelancers", description: "Get paid from clients and platforms abroad", href: "/for-creators-and-freelancers" },
          { label: "Businesses", description: "Accounts, payroll and suppliers", href: "/for-growing-businesses" },
          { label: "Marketplaces and platforms", description: "Collect and pay out at scale", href: "/for-platforms-and-marketplaces" },
          { label: "E-commerce", description: "Collect, restock and advertise", href: "/for-ecommerce" },
          { label: "Logistics and supply chain", description: "Drivers, agents and border costs", href: "/for-logistics-and-supply-chain" },
          { label: "Travel and hospitality", description: "Bookings in, local costs out", href: "/for-travel-and-hospitality" },
        ],
      },
      {
        heading: "More",
        links: [
          { label: "Importers and exporters", description: "Suppliers abroad, buyers abroad", href: "/for-importers-and-exporters" },
          { label: "Agencies and ad spenders", description: "A card per client", href: "/for-agencies-and-ad-spenders" },
          { label: "NGOs and aid", description: "Grants in, field payments out", href: "/for-ngos-and-aid" },
          { label: "Fintechs and wallets", description: "Cash-out and off-ramps", href: "/for-fintechs-and-wallets" },
          { label: "Remittance companies", description: "Last-mile delivery", href: "/for-remittance-companies" },
          { label: "All solutions", description: "13 customer groups", href: "/payments" },
        ],
      },
    ],
  },
  {
    label: "Products",
    groups: [
      {
        links: [
          { label: "Cross-border payments", description: "Into and out of 30+ countries", href: "/cross-border-payments" },
          { label: "Business accounts", description: "30 currencies in your name", href: "/business-accounts" },
          { label: "Accounts by country", description: "Israel, UK, UAE, Japan and 26 more", href: "/business-accounts-by-country" },
          { label: "Payments", description: "Payouts and collections", href: "/payments" },
          { label: "Virtual cards", description: "USD cards", href: "/virtual-cards" },
          { label: "Stablecoins", description: "USDT and USDC", href: "/stablecoins" },
          { label: "Pricing", description: "Every fee, line by line", href: "/pricing" },
        ],
      },
    ],
  },
  {
    label: "Resources",
    groups: [
      {
        links: [
          { label: "Blog and guides", description: "For finance teams", href: "/blog" },
          { label: "Help centre", description: "Common questions", href: "/help" },
          { label: "About", description: "Mboka and ElementPay", href: "/about" },
          { label: "Security", description: "How funds are protected", href: "/security-and-compliance" },
        ],
      },
    ],
  },
];

export const HEADER_LOGIN_HREF = "/login";
export const HEADER_TALK_HREF = "/contact";
/** Self-serve onboarding: businesses open an account without talking to us first. */
export const HEADER_SIGNUP_HREF = "/signup";
