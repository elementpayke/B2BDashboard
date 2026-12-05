import { ELEMENTPAY_URL, SITE_NAME, SITE_URL, absoluteUrl } from "./site";

/** Structured data (schema.org JSON-LD) builders for the public pages. */

export type JsonLdObject = { "@context"?: string; "@type": string; [key: string]: unknown };

export type FaqEntry = { question: string; answer: string };

export type Crumb = { name: string; path: string };

const ORG_ID = `${SITE_URL}/#organization`;

export function organizationJsonLd(description: string): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE_NAME,
    url: SITE_URL,
    logo: absoluteUrl("/brand/mboka-logo.svg"),
    description,
    parentOrganization: {
      "@type": "Organization",
      name: "ElementPay",
      url: ELEMENTPAY_URL,
    },
  };
}

export function websiteJsonLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SITE_NAME,
    url: SITE_URL,
    publisher: { "@id": ORG_ID },
  };
}

/** A business service Mboka offers (an account currency, a payout corridor…). */
export function serviceJsonLd(input: {
  name: string;
  description: string;
  path: string;
  serviceType: string;
  areaServed?: string[];
}): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FinancialProduct",
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    category: input.serviceType,
    provider: { "@id": ORG_ID, "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    ...(input.areaServed?.length
      ? { areaServed: input.areaServed.map((name) => ({ "@type": "Country", name })) }
      : {}),
  };
}

export function faqPageJsonLd(entries: FaqEntry[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((e) => ({
      "@type": "Question",
      name: e.question,
      acceptedAnswer: { "@type": "Answer", text: e.answer },
    })),
  };
}

export function breadcrumbJsonLd(crumbs: Crumb[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
}

/**
 * Serialise for a <script type="application/ld+json"> tag. `<` is escaped so
 * copy containing "</script>" can never close the tag early.
 */
export function serializeJsonLd(data: JsonLdObject | JsonLdObject[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
