import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaqSection } from "@/features/marketing/FaqSection";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { BulletCard, LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { USE_CASES } from "@/features/marketing/content/useCases";
import { loadPayoutCountries, loadPayoutCountriesOrEmpty } from "@/features/marketing/coverage";
import { breadcrumbJsonLd, serviceJsonLd } from "@/features/marketing/jsonLd";
import { languageAlternates } from "@/features/marketing/languageAlternates";
import {
  payoutDescription,
  payoutFaq,
  payoutQuickAnswer,
  payoutTitle,
} from "@/features/marketing/payoutContent";

// Explicit instead of Next's generated global `PageProps`, which only exists
// after `next dev`/`next build`/`next typegen` (CI typechecks without it).
type Props = { params: Promise<{ country: string }> };

// Live coverage: re-read daily. Countries added to the catalog after a build
// render on first request; ones it drops 404 on the next revalidation.
export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await loadPayoutCountriesOrEmpty()).map((c) => ({ country: c.slug }));
}

/** Throws (→ 5xx, crawlers retry) when coverage can't be read; never guesses. */
async function findCountry(slug: string) {
  const countries = await loadPayoutCountries();
  return { country: countries.find((c) => c.slug === slug), countries };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country: slug } = await params;
  const { country } = await findCountry(slug);
  if (!country) return {};
  const path = `/payouts/${country.slug}`;
  const title = payoutTitle(country);
  const description = payoutDescription(country);
  return {
    title,
    description,
    alternates: { canonical: path, languages: languageAlternates(path) },
    openGraph: { title: `${title} · Mboka`, description, url: path, type: "website" },
  };
}

export default async function PayoutCountryPage({ params }: Props) {
  const { country: slug } = await params;
  const { country, countries } = await findCountry(slug);
  if (!country) notFound();
  const path = `/payouts/${country.slug}`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Payouts", path: "/payouts" },
    { name: country.name, path },
  ];

  return (
    <MarketingShell>
      <JsonLd
        data={[
          breadcrumbJsonLd(crumbs),
          serviceJsonLd({
            name: `Business payouts to ${country.name}`,
            description: payoutDescription(country),
            path,
            serviceType: "Business payouts",
            areaServed: [country.name],
          }),
        ]}
      />
      <PageIntro
        crumbs={crumbs}
        eyebrow={`Payouts · ${country.currency}`}
        title={payoutTitle(country)}
        quickAnswer={payoutQuickAnswer(country)}
      />
      <Section title={`Ways to pay in ${country.name}`}>
        <div className="grid gap-4 desktop:grid-cols-2">
          {country.rails.map((rail) => (
            <BulletCard
              key={rail.type}
              title={rail.label}
              items={[...(rail.options.length ? [`Providers: ${rail.options.join(", ")}`] : []), rail.arrival]}
            />
          ))}
        </div>
      </Section>
      <FaqSection id="payout-faq" title={`Paying in ${country.name}`} entries={payoutFaq(country)} />
      <Section title="More countries and guides">
        <LinkGrid
          links={[
            ...countries
              .filter((c) => c.slug !== country.slug)
              .slice(0, 6)
              .map((c) => ({ label: `Send money to ${c.name}`, href: `/payouts/${c.slug}`, detail: c.currency })),
            ...USE_CASES.map((u) => ({ label: u.title, href: `/use-cases/${u.slug}` })),
          ]}
        />
      </Section>
    </MarketingShell>
  );
}
