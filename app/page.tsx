import type { Metadata } from "next";
import Landing from "@/components/Landing";
import { JsonLd } from "@/features/marketing/JsonLd";
import { organizationJsonLd, websiteJsonLd } from "@/features/marketing/jsonLd";

const TITLE = "Business Banking, Cards & Payouts for Africa";
const DESCRIPTION =
  "USD and EUR business accounts, USD virtual cards, payouts to mobile money and bank accounts, and USDC and USDT balances for businesses in Africa and the Global South.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${TITLE} · Mboka`,
    description: DESCRIPTION,
    url: "/",
    siteName: "Mboka",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} · Mboka`,
    description: DESCRIPTION,
  },
};

// `sameAs` is left out until real social profile URLs are confirmed.
// The landing FAQ renders its own FAQPage data (features/marketing/FaqSection).
const STRUCTURED_DATA = [organizationJsonLd(DESCRIPTION), websiteJsonLd()];

export default function Home() {
  return (
    <>
      <JsonLd data={STRUCTURED_DATA} />
      <Landing />
    </>
  );
}
