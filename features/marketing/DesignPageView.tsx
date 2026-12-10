import type { Metadata } from "next";
import { ContactChannels } from "./ContactChannels";
import { DesignContent } from "./DesignContent";
import { designFaq, isKnownPath, type DesignPage } from "./designPages";
import { JsonLd } from "./JsonLd";
import { breadcrumbJsonLd, faqPageJsonLd } from "./jsonLd";
import { MarketingShell } from "./MarketingShell";
import { Breadcrumbs } from "./PageParts";

/** "security-and-compliance" → "Security and compliance". */
function slugName(slug: string): string {
  const words = (slug.split("/").pop() ?? slug).replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Metadata for a page from the Mboka site design. */
export function designPageMetadata(page: DesignPage): Metadata {
  const path = `/${page.slug}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: path },
    openGraph: { title: `${page.title} · Mboka`, description: page.description, url: path, type: "website" },
  };
}

/** A page from the Mboka site design inside the public-site shell (server component). */
export function DesignPageView({ page, lang }: { page: DesignPage; lang?: string }) {
  const path = `/${page.slug}`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: page.crumbs.at(-1) ?? slugName(page.slug), path },
  ];
  const faq = designFaq(page);

  return (
    <MarketingShell>
      <JsonLd data={faq.length ? [breadcrumbJsonLd(crumbs), faqPageJsonLd(faq)] : breadcrumbJsonLd(crumbs)} />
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
