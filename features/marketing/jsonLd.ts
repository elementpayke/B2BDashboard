import {
  ELEMENTPAY_URL,
  SITE_ALTERNATE_NAMES,
  SITE_NAME,
  SITE_SAME_AS,
  SITE_URL,
  absoluteUrl,
} from "./site";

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
    alternateName: SITE_ALTERNATE_NAMES,
    url: SITE_URL,
    logo: absoluteUrl("/brand/mboka-logo.svg"),
    description,
    // Topics answer engines (AEO / GEO / AIO) associate with the brand.
    knowsAbout: [
      "Business banking for emerging markets",
      "Cross-border payments for emerging markets",
      "Mobile money payouts",
      "Multi-currency business accounts",
      "USD virtual cards for business",
      "Stablecoin settlement (USDC, USDT)",
    ],
    parentOrganization: {
      "@type": "Organization",
      name: "ElementPay",
      url: ELEMENTPAY_URL,
    },
    ...(SITE_SAME_AS.length ? { sameAs: SITE_SAME_AS } : {}),
  };
}

export function websiteJsonLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SITE_NAME,
    // Google reads WebSite name/alternateName for the site name in results.
    alternateName: SITE_ALTERNATE_NAMES,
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

/** Numbered steps on a page ("How it works"), for answer engines. */
export function howToJsonLd(input: {
  name: string;
  description: string;
  path: string;
  steps: { title: string; body: string }[];
}): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    step: input.steps.map((s, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: s.title,
      text: s.body,
    })),
  };
}

/** A blog article, published by Mboka (no personal byline is claimed). */
export function articleJsonLd(input: { title: string; description: string; path: string; published: string }): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: input.title,
    description: input.description,
    url: absoluteUrl(input.path),
    mainEntityOfPage: absoluteUrl(input.path),
    datePublished: input.published,
    dateModified: input.published,
    author: { "@id": ORG_ID, "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    publisher: { "@id": ORG_ID },
  };
}

/**
 * The page itself: its language and when its copy was last reviewed, tied to
 * the site and the organisation so answer engines can attribute and date it.
 */
export function webPageJsonLd(input: {
  title: string;
  description: string;
  path: string;
  inLanguage: string;
  dateModified: string;
}): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: input.title,
    description: input.description,
    url: absoluteUrl(input.path),
    inLanguage: input.inLanguage,
    dateModified: input.dateModified,
    isPartOf: { "@type": "WebSite", url: SITE_URL, name: SITE_NAME },
    publisher: { "@id": ORG_ID },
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
