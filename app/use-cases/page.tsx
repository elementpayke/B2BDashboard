import type { Metadata } from "next";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { USE_CASES } from "@/features/marketing/content/useCases";
import { breadcrumbJsonLd } from "@/features/marketing/jsonLd";

const TITLE = "What businesses use Mboka for";
const DESCRIPTION =
  "How businesses use Mboka to pay contractors in Africa, pay overseas suppliers in stablecoins and get paid by customers abroad.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/use-cases" },
  openGraph: { title: `${TITLE} · Mboka`, description: DESCRIPTION, url: "/use-cases", type: "website" },
};

export default function UseCasesIndexPage() {
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Use cases", path: "/use-cases" },
  ];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <PageIntro
        crumbs={crumbs}
        title={TITLE}
        quickAnswer="Businesses use Mboka to pay contractors and suppliers, in local currency or stablecoins, and to get paid by customers abroad — from one business account."
      />
      <Section title="Use cases">
        <LinkGrid links={USE_CASES.map((u) => ({ label: u.title, href: `/use-cases/${u.slug}`, detail: u.quickAnswer }))} />
      </Section>
    </MarketingShell>
  );
}
