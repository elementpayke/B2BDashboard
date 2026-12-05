import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactChannels } from "@/features/marketing/ContactChannels";
import { DesignContent } from "@/features/marketing/DesignContent";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { Breadcrumbs } from "@/features/marketing/PageParts";
import { DESIGN_PAGES, designFaq, findDesignPage, isKnownPath } from "@/features/marketing/designPages";
import { breadcrumbJsonLd, faqPageJsonLd } from "@/features/marketing/jsonLd";

// Explicit instead of Next's generated global `PageProps`, which only exists
// after `next dev`/`next build`/`next typegen` (CI typechecks without it).
type Props = { params: Promise<{ slug: string }> };

/**
 * The Mboka site design's top-level pages (solutions, products, resources,
 * contact): /for-ecommerce, /pricing, /blog, /contact … Static routes such
 * as /accounts or /login always win over this segment.
 */
export const dynamicParams = false;

/** "security-and-compliance" → "Security and compliance". */
function slugName(slug: string): string {
  const words = slug.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function generateStaticParams() {
  return DESIGN_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = findDesignPage(slug);
  if (!page) return {};
  const path = `/${page.slug}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: path },
    openGraph: { title: `${page.title} · Mboka`, description: page.description, url: path, type: "website" },
  };
}

export default async function DesignPageRoute({ params }: Props) {
  const { slug } = await params;
  const page = findDesignPage(slug);
  if (!page) notFound();
  const path = `/${page.slug}`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: page.crumbs.at(-1) ?? slugName(page.slug), path },
  ];
  const faq = designFaq(page);

  return (
    <MarketingShell>
      <JsonLd data={faq.length ? [breadcrumbJsonLd(crumbs), faqPageJsonLd(faq)] : breadcrumbJsonLd(crumbs)} />
      <div className="mx-auto w-full max-w-content px-4 pt-8 desktop:px-6">
        <Breadcrumbs crumbs={crumbs} />
      </div>
      <DesignContent
        nodes={page.main}
        ctx={{ isKnownPath, formSlot: page.hasContactForm ? <ContactChannels /> : undefined }}
      />
    </MarketingShell>
  );
}
