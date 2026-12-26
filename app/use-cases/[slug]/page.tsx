import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaqSection } from "@/features/marketing/FaqSection";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { USE_CASES, findUseCase } from "@/features/marketing/content/useCases";
import { breadcrumbJsonLd, howToJsonLd } from "@/features/marketing/jsonLd";

// Explicit instead of Next's generated global `PageProps`, which only exists
// after `next dev`/`next build`/`next typegen` (CI typechecks without it).
type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return USE_CASES.map((u) => ({ slug: u.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const useCase = findUseCase(slug);
  if (!useCase) return {};
  const path = `/use-cases/${useCase.slug}`;
  const { title, description } = useCase.seo ?? useCase;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: `${title} · Mboka`, description, url: path, type: "article" },
  };
}

export default async function UseCasePage({ params }: Props) {
  const { slug } = await params;
  const useCase = findUseCase(slug);
  if (!useCase) notFound();
  const crumbs = [
    { name: "Home", path: "/" },
    { name: useCase.seo?.title ?? useCase.title, path: `/use-cases/${useCase.slug}` },
  ];

  return (
    <MarketingShell>
      <JsonLd
        data={[
          breadcrumbJsonLd(crumbs),
          howToJsonLd({
            name: useCase.seo?.title ?? useCase.title,
            description: useCase.quickAnswer,
            path: `/use-cases/${useCase.slug}`,
            steps: useCase.steps,
          }),
        ]}
      />
      <PageIntro crumbs={crumbs} eyebrow="Use case" title={useCase.title} quickAnswer={useCase.quickAnswer} intro={useCase.description} />
      <Section title="How it works">
        <ol className="grid list-none gap-4 p-0 desktop:grid-cols-3">
          {useCase.steps.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-border bg-card p-5">
              <span className="text-label tracking-label text-muted-foreground uppercase">Step {i + 1}</span>
              <h3 className="mt-2 font-display text-title text-foreground">{step.title}</h3>
              <p className="mt-2 text-body leading-relaxed text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </Section>
      <FaqSection id="use-case-faq" title="Common questions" entries={useCase.faq} />
      <Section title="Related">
        <LinkGrid links={useCase.related} />
      </Section>
    </MarketingShell>
  );
}
