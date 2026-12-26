import type { Metadata } from "next";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { COMPARISONS } from "@/features/marketing/content/comparisons";
import { breadcrumbJsonLd } from "@/features/marketing/jsonLd";

const TITLE = "Compare Mboka with other business accounts";
const DESCRIPTION =
  "How Mboka compares with Wise Business, Payoneer, Grey, Verto, Mercury and traditional banks for local accounts, payouts, cards and FX.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/compare" },
  openGraph: { title: `${TITLE} · Mboka`, description: DESCRIPTION, url: "/compare", type: "website" },
};

export default function ComparePage() {
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Compare", path: "/compare" },
  ];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <PageIntro
        crumbs={crumbs}
        eyebrow="Comparison"
        title={TITLE}
        quickAnswer="Mboka gives a registered business local accounts in emerging-market currencies such as KES and NGN in its own name, with no local company needed, alongside USD, EUR and GBP accounts, USD virtual cards and mobile money payouts. These pages compare it with the alternatives, feature by feature."
      />
      <Section title="Comparisons">
        <LinkGrid
          links={[
            ...COMPARISONS.map((c) => ({ label: `Mboka vs ${c.name}`, href: `/${c.slug}`, detail: c.theirFocus })),
            { label: "Mboka vs Payoneer", href: "/mboka-vs-payoneer", detail: "Marketplace and client payments." },
          ]}
        />
      </Section>
    </MarketingShell>
  );
}
