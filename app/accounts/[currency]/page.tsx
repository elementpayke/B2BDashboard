import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaqSection } from "@/features/marketing/FaqSection";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { BulletCard, LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { ACCOUNT_CURRENCIES, accountBySlug } from "@/features/marketing/content/accounts";
import { USE_CASES } from "@/features/marketing/content/useCases";
import { breadcrumbJsonLd, serviceJsonLd } from "@/features/marketing/jsonLd";

// Explicit instead of Next's generated global `PageProps`, which only exists
// after `next dev`/`next build`/`next typegen` (CI typechecks without it).
type Props = { params: Promise<{ currency: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return ACCOUNT_CURRENCIES.map((a) => ({ currency: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { currency } = await params;
  const account = accountBySlug(currency);
  if (!account) return {};
  const path = `/accounts/${account.slug}`;
  return {
    title: account.title,
    description: account.description,
    alternates: { canonical: path },
    openGraph: { title: `${account.title} · Mboka`, description: account.description, url: path, type: "website" },
  };
}

export default async function AccountCurrencyPage({ params }: Props) {
  const { currency } = await params;
  const account = accountBySlug(currency);
  if (!account) notFound();
  const path = `/accounts/${account.slug}`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Accounts", path: "/accounts" },
    { name: `${account.code} account`, path },
  ];

  return (
    <MarketingShell>
      <JsonLd
        data={[
          breadcrumbJsonLd(crumbs),
          serviceJsonLd({
            name: `Mboka ${account.code} business account`,
            description: account.description,
            path,
            serviceType: "Business bank account",
          }),
        ]}
      />
      <PageIntro
        crumbs={crumbs}
        eyebrow={`${account.code} · ${account.name}`}
        title={account.title}
        quickAnswer={account.quickAnswer}
        intro={account.availability}
        ctaLabel={`Open a ${account.code} account`}
      />
      <Section title={`What you can do with a ${account.code} account`}>
        <div className="grid gap-4 desktop:grid-cols-2">
          <BulletCard title="Get paid" items={account.receive} />
          <BulletCard title="Use the money" items={account.use} />
        </div>
      </Section>
      <FaqSection id="account-faq" title={`${account.code} account questions`} entries={account.faq} />
      <Section title="Other accounts and guides">
        <LinkGrid
          links={[
            ...ACCOUNT_CURRENCIES.filter((a) => a.slug !== account.slug).map((a) => ({
              label: `${a.code} account`,
              href: `/accounts/${a.slug}`,
              detail: a.name,
            })),
            ...USE_CASES.map((u) => ({ label: u.title, href: `/use-cases/${u.slug}` })),
            {
              label: "Open a local account without a local company",
              href: "/blog/open-local-business-account-without-local-company",
              detail: "Guide",
            },
            { label: "Mboka vs a traditional bank", href: "/mboka-vs-traditional-banks", detail: "Comparison" },
          ]}
        />
      </Section>
    </MarketingShell>
  );
}
