import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  DesignPageView,
  designPageMetadata,
} from "@/features/marketing/DesignPageView";
import {
  ComparisonPageView,
  comparisonMetadata,
} from "@/features/marketing/ComparisonPageView";
import {
  COMPARISONS,
  findComparison,
} from "@/features/marketing/content/comparisons";
import { DESIGN_PAGES, findDesignPage } from "@/features/marketing/designPages";

// Explicit instead of Next's generated global `PageProps`, which only exists
// after `next dev`/`next build`/`next typegen` (CI typechecks without it).
type Props = { params: Promise<{ slug: string }> };

/**
 * The Mboka site design's top-level pages (solutions, products, resources,
 * contact): /for-ecommerce, /pricing, /blog, /contact … Static routes such
 * as /accounts or /login always win over this segment. Nested design pages
 * (/fr/…) have their own route.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return [
    // /exchange-rates has its own route (live rates).
    ...DESIGN_PAGES.filter(
      (p) => !p.slug.includes("/") && p.slug !== "exchange-rates",
    ).map((p) => ({ slug: p.slug })),
    ...COMPARISONS.map((c) => ({ slug: c.slug })),
  ];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const comparison = findComparison(slug);
  if (comparison) return comparisonMetadata(comparison);
  const page = findDesignPage(slug);
  return page ? designPageMetadata(page) : {};
}

export default async function DesignPageRoute({ params }: Props) {
  const { slug } = await params;
  const comparison = findComparison(slug);
  if (comparison) return <ComparisonPageView comparison={comparison} />;
  const page = findDesignPage(slug);
  if (!page) notFound();
  return <DesignPageView page={page} />;
}
