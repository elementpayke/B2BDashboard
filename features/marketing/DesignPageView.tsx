import type { Metadata } from "next";
import { ContactChannels } from "./ContactChannels";
import { DesignContent } from "./DesignContent";
import { designFaq, isKnownPath, type DesignPage } from "./designPages";
import { JsonLd } from "./JsonLd";
import { articleJsonLd, breadcrumbJsonLd, faqPageJsonLd, serviceJsonLd, webPageJsonLd, type JsonLdObject } from "./jsonLd";
import { languageAlternates, pathLanguage } from "./languageAlternates";
import { MarketingShell } from "./MarketingShell";
import { Breadcrumbs } from "./PageParts";
import { CONTENT_UPDATED } from "./site";

/** "security-and-compliance" → "Security and compliance". */
function slugName(slug: string): string {
  const words = (slug.split("/").pop() ?? slug).replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type Product = { serviceType: string; areaServed?: string[] };

/**
 * Design pages that describe something Mboka offers get FinancialProduct data
 * (what it is, where it's served); guides, comparisons and company pages don't.
 */
const DESIGN_PRODUCTS: Record<string, Product> = {
  "business-accounts": { serviceType: "Business accounts" },
  "business-accounts-by-country": { serviceType: "Business accounts" },
  "business-bank-account-nigeria": { serviceType: "Business accounts", areaServed: ["Nigeria"] },
  "virtual-cards": { serviceType: "Virtual cards" },
  "virtual-dollar-card-nigeria": { serviceType: "Virtual cards", areaServed: ["Nigeria"] },
  stablecoins: { serviceType: "Stablecoin accounts" },
  "usdt-to-mpesa": { serviceType: "Stablecoin off-ramp", areaServed: ["Kenya"] },
  payments: { serviceType: "Business payouts" },
  "cross-border-payments": { serviceType: "Cross-border payments" },
  "bulk-payouts": { serviceType: "Bulk payouts" },
  "pay-contractors-in-kenya": { serviceType: "Business payouts", areaServed: ["Kenya"] },
  "fr/paiements-senegal": { serviceType: "Business payouts", areaServed: ["Senegal"] },
};

function designProduct(page: DesignPage): Product | undefined {
  // "Send money to Benin: XOF payouts" → payouts served in Benin.
  const country = /^Send money to (.+?):/.exec(page.title)?.[1];
  if (page.slug.startsWith("send-money-to-") && country) return { serviceType: "Business payouts", areaServed: [country] };
  return DESIGN_PRODUCTS[page.slug];
}

/** Metadata for a page from the Mboka site design. */
export function designPageMetadata(page: DesignPage): Metadata {
  const path = `/${page.slug}`;
  const og = { title: `${page.title} · Mboka`, description: page.description, url: path };
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: path, languages: languageAlternates(path) },
    openGraph: page.published
      ? { ...og, type: "article", publishedTime: page.published }
      : { ...og, type: "website" },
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
  const isPost = page.slug.startsWith("blog/");
  const crumbs = [
    { name: "Home", path: "/" },
    ...(isPost ? [{ name: "Blog", path: "/blog" }] : []),
    { name: page.crumbs.at(-1) ?? slugName(page.slug), path },
  ];
  const faq = designFaq(page);
  const product = designProduct(page);
  const { title, description } = page;
  const structured: JsonLdObject[] = [
    breadcrumbJsonLd(crumbs),
    webPageJsonLd({ title, description, path, inLanguage: pathLanguage(path), dateModified: CONTENT_UPDATED }),
    ...(product ? [serviceJsonLd({ name: title, description, path, ...product })] : []),
    ...(page.published ? [articleJsonLd({ title, description, path, published: page.published })] : []),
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
