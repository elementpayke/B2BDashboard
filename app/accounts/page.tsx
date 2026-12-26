import type { Metadata } from "next";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { ACCOUNT_CURRENCIES } from "@/features/marketing/content/accounts";
import { breadcrumbJsonLd } from "@/features/marketing/jsonLd";

const TITLE = "Business accounts in USD, EUR, GBP and CAD";
const DESCRIPTION =
  "Mboka business accounts: your own USD and EUR account details, GBP and CAD where eligible, and USDC and USDT balances in one app.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/accounts" },
  openGraph: { title: `${TITLE} · Mboka`, description: DESCRIPTION, url: "/accounts", type: "website" },
};

export default function AccountsIndexPage() {
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Accounts", path: "/accounts" },
  ];
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <PageIntro
        crumbs={crumbs}
        title={TITLE}
        quickAnswer="Mboka gives verified businesses their own USD and EUR account details, GBP and CAD accounts where eligible, and USDC, USDT and EURC balances — all in one business app."
      />
      <Section title="Choose a currency">
        <LinkGrid
          links={ACCOUNT_CURRENCIES.map((a) => ({
            label: `${a.code} account`,
            href: `/accounts/${a.slug}`,
            detail: a.quickAnswer,
          }))}
        />
      </Section>
    </MarketingShell>
  );
}
