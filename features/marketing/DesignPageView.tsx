import type { Metadata } from "next";
import { ContactChannels } from "./ContactChannels";
import { DesignContent } from "./DesignContent";
import { designFaq, isKnownPath, type DesignPage } from "./designPages";
import { JsonLd } from "./JsonLd";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  serviceJsonLd,
  webPageJsonLd,
  type JsonLdObject,
} from "./jsonLd";
import { languageAlternates, pathLanguage } from "./languageAlternates";
import { CONTENT_UPDATED } from "./site";
import { MarketingShell } from "./MarketingShell";
import { Breadcrumbs } from "./PageParts";

/** "security-and-compliance" → "Security and compliance". */
function slugName(slug: string): string {
  const words = (slug.split("/").pop() ?? slug).replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Design pages that describe something Mboka offers get FinancialProduct
 * data (what it is, where it's served); guides and company pages don't.
 */
const DESIGN_PRODUCTS: Record<
  string,
  { serviceType: string; areaServed?: string[] }
> = {
  "business-accounts": { serviceType: "Business accounts" },
  "business-accounts-by-country": { serviceType: "Business accounts" },
  "business-bank-account-nigeria": {
    serviceType: "Business accounts",
    areaServed: ["Nigeria"],
  },
  "virtual-cards": { serviceType: "Virtual cards" },
  "virtual-dollar-card-nigeria": {
    serviceType: "Virtual cards",
    areaServed: ["Nigeria"],
  },
  stablecoins: { serviceType: "Stablecoin accounts" },
  "usdt-to-mpesa": {
    serviceType: "Stablecoin off-ramp",
    areaServed: ["Kenya"],
  },
  payments: { serviceType: "Business payouts" },
  "cross-border-payments": { serviceType: "Cross-border payments" },
  "bulk-payouts": { serviceType: "Bulk payouts" },
  "pay-contractors-in-kenya": {
    serviceType: "Business payouts",
    areaServed: ["Kenya"],
  },
  "send-money-to-kenya": {
    serviceType: "Business payouts",
    areaServed: ["Kenya"],
  },
  "send-money-to-nigeria": {
    serviceType: "Business payouts",
    areaServed: ["Nigeria"],
  },
  "send-money-to-south-africa": {
    serviceType: "Business payouts",
    areaServed: ["South Africa"],
  },
  "send-money-to-uganda": {
    serviceType: "Business payouts",
    areaServed: ["Uganda"],
  },
  "send-money-to-tanzania": {
    serviceType: "Business payouts",
    areaServed: ["Tanzania"],
  },
  "send-money-to-rwanda": {
    serviceType: "Business payouts",
    areaServed: ["Rwanda"],
  },
  "send-money-to-zambia": {
    serviceType: "Business payouts",
    areaServed: ["Zambia"],
  },
  "fr/paiements-senegal": {
    serviceType: "Business payouts",
    areaServed: ["Senegal"],
  },
};

/** Metadata for a page from the Mboka site design. */
export function designPageMetadata(page: DesignPage): Metadata {
  const path = `/${page.slug}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: path, languages: languageAlternates(path) },
    openGraph: {
      title: `${page.title} · Mboka`,
      description: page.description,
      url: path,
      type: "website",
    },
  };
}

/** A page from the Mboka site design inside the public-site shell (server component). */
export function DesignPageView({
  page,
  lang,
  extraJsonLd = [],
}: {
  page: DesignPage;
  lang?: string;
  /** Page-specific structured data (e.g. live exchange rates). */
  extraJsonLd?: JsonLdObject[];
}) {
  const path = `/${page.slug}`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: page.crumbs.at(-1) ?? slugName(page.slug), path },
  ];
  const faq = designFaq(page);
  const product = DESIGN_PRODUCTS[page.slug];
  const structured: JsonLdObject[] = [
    breadcrumbJsonLd(crumbs),
    webPageJsonLd({
      title: page.title,
      description: page.description,
      path,
      inLanguage: pathLanguage(path),
      dateModified: CONTENT_UPDATED,
    }),
    ...(product
      ? [
          serviceJsonLd({
            name: page.title,
            description: page.description,
            path,
            ...product,
          }),
        ]
      : []),
    ...(faq.length ? [faqPageJsonLd(faq)] : []),
    ...extraJsonLd,
  ];

  return (
    <MarketingShell>
      <JsonLd data={structured} />
      <div lang={lang}>
        <div className="mx-auto w-full max-w-content px-4 pt-8 desktop:px-6">
          <Breadcrumbs crumbs={crumbs} />
        </div>
        <DesignContent
          nodes={page.main}
          ctx={{
            isKnownPath,
            lang: lang === "fr" ? "fr" : "en",
            formSlot: page.hasContactForm ? <ContactChannels /> : undefined,
          }}
        />
      </div>
    </MarketingShell>
  );
}
