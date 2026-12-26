import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignPageView, designPageMetadata } from "@/features/marketing/DesignPageView";
import { DESIGN_PAGES, findDesignPage } from "@/features/marketing/designPages";

/** French pages from the Mboka site design: /fr/paiements-senegal … */
export const dynamicParams = false;

export function generateStaticParams() {
  return DESIGN_PAGES.filter((p) => p.slug.startsWith("fr/")).map((p) => ({ slug: p.slug.slice(3) }));
}

export async function generateMetadata({ params }: PageProps<"/fr/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = findDesignPage(`fr/${slug}`);
  return page ? { ...designPageMetadata(page), openGraph: { ...designPageMetadata(page).openGraph, locale: "fr_FR" } } : {};
}

export default async function FrenchDesignPageRoute({ params }: PageProps<"/fr/[slug]">) {
  const { slug } = await params;
  const page = findDesignPage(`fr/${slug}`);
  if (!page) notFound();
  return <DesignPageView page={page} lang="fr" />;
}
