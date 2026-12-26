import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/EmptyState";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { CoverageUnavailableError, loadPayoutCountries, type PayoutCountry } from "@/features/marketing/coverage";
import { breadcrumbJsonLd } from "@/features/marketing/jsonLd";
import { railSummary } from "@/features/marketing/payoutContent";

// Rendered per request so an outage never gets cached as the page for a day.
// The catalog fetch itself is still cached for 24h (coverage.ts), so this
// costs no extra backend calls while the backend is healthy.
export const dynamic = "force-dynamic";

const TITLE = "Business payouts to mobile money and bank accounts";
const DESCRIPTION =
  "Countries Mboka pays out to by mobile money and bank transfer, read from live coverage and updated daily.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/payouts" },
  openGraph: { title: `${TITLE} · Mboka`, description: DESCRIPTION, url: "/payouts", type: "website" },
};

type Coverage = { status: "ok"; countries: PayoutCountry[] } | { status: "unavailable" };

async function readCoverage(): Promise<Coverage> {
  try {
    return { status: "ok", countries: await loadPayoutCountries() };
  } catch (err) {
    if (err instanceof CoverageUnavailableError) return { status: "unavailable" };
    throw err;
  }
}

export default async function PayoutsIndexPage() {
  const coverage = await readCoverage();
  const countries = coverage.status === "ok" ? coverage.countries : [];
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Payouts", path: "/payouts" },
  ];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <PageIntro
        crumbs={crumbs}
        title={TITLE}
        quickAnswer={
          countries.length > 0
            ? `Mboka pays out to mobile money and bank accounts in ${countries.length} countries from one business balance; the list below comes from live coverage.`
            : "Mboka pays out to mobile money and bank accounts from one business balance, in the countries its live coverage supports."
        }
      />
      <Section title="Countries">
        {coverage.status === "unavailable" ? (
          <EmptyState
            tone="error"
            title="Coverage list unavailable"
            description="We couldn't load live payout coverage just now. Please try again shortly."
          />
        ) : countries.length === 0 ? (
          <EmptyState
            title="No payout countries listed"
            description="Live coverage doesn't list any payout countries right now. Talk to us about the corridor you need."
          />
        ) : (
          <LinkGrid
            links={countries.map((c) => ({
              label: c.name,
              href: `/payouts/${c.slug}`,
              detail: `${c.currency} · ${railSummary(c)}`,
            }))}
          />
        )}
      </Section>
    </MarketingShell>
  );
}
