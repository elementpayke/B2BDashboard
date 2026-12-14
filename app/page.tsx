import type { Metadata } from "next";
import { SiteLanding } from "@/features/marketing/landing/SiteLanding";
import { JsonLd } from "@/features/marketing/JsonLd";
import { organizationJsonLd, websiteJsonLd } from "@/features/marketing/jsonLd";

// Brand first: people searching "Mboka" should see the name at the start of the result.
const TITLE = "Mboka: Business Banking, Cards & Payouts";
const DESCRIPTION =
  "USD and EUR business accounts, USD virtual cards, payouts to mobile money and bank accounts, and USDC and USDT balances for businesses in emerging markets.";

// Positioning terms for search and AI answer engines (AEO / GEO / AIO).
const KEYWORDS = [
  "emerging markets business banking",
  "business accounts for emerging markets",
  "cross-border payments for emerging markets",
  "emerging market payouts",
  "mobile money payouts",
  "Mboka business account",
  "Mboka by ElementPay",
  "USD business account",
  "EUR business account",
  "USD virtual cards for business",
  "USDC and USDT business accounts",
  "stablecoin settlement",
  "Mboka",
];

export const metadata: Metadata = {
  // `absolute` skips the layout's "%s · Mboka" template, which would repeat the name.
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: KEYWORDS,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    siteName: "Mboka",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

// `sameAs` comes from SITE_SAME_AS (features/marketing/site.ts) once real profile URLs are added.
// The homepage FAQ renders its own FAQPage data (features/marketing/landing/faqJsonLd).
const STRUCTURED_DATA = [organizationJsonLd(DESCRIPTION), websiteJsonLd()];

export default function Home() {
  return (
    <>
      <JsonLd data={STRUCTURED_DATA} />
      <SiteLanding />
    </>
  );
}
