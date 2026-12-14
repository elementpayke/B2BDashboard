import type { Metadata } from "next";
import { FaqSection } from "./FaqSection";
import { JsonLd } from "./JsonLd";
import { MarketingShell } from "./MarketingShell";
import { BulletCard, LinkGrid, PageIntro, Section } from "./PageParts";
import { COMPARISONS, type Comparison } from "./content/comparisons";
import { breadcrumbJsonLd } from "./jsonLd";

export function comparisonMetadata(c: Comparison): Metadata {
  const path = `/${c.slug}`;
  return {
    title: c.title,
    description: c.description,
    alternates: { canonical: path },
    openGraph: { title: `${c.title} · Mboka`, description: c.description, url: path, type: "article" },
  };
}

/** One "Mboka vs …" page, rendered from features/marketing/content/comparisons.ts. */
export function ComparisonPageView({ comparison: c }: { comparison: Comparison }) {
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Compare", path: "/compare" },
    { name: `Mboka vs ${c.name}`, path: `/${c.slug}` },
  ];
  const themLabel = c.name.replace(/^a /, "A ");

  return (
    <MarketingShell>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <PageIntro
        crumbs={crumbs}
        eyebrow="Comparison"
        title={c.title}
        quickAnswer={c.quickAnswer}
        intro={`What ${c.name} is built for: ${c.theirFocus}`}
        updated={c.checked}
      />
      <Section title={`Mboka compared with ${c.name}`}>
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-table border-collapse text-left text-body">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="p-4 font-display text-body-lg font-bold text-foreground">
                  Feature
                </th>
                <th scope="col" className="p-4 font-display text-body-lg font-bold text-foreground">
                  Mboka
                </th>
                <th scope="col" className="p-4 font-display text-body-lg font-bold text-foreground">
                  {themLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {c.rows.map((r) => (
                <tr key={r.feature} className="border-b border-border last:border-b-0">
                  <th scope="row" className="p-4 align-top font-semibold text-foreground">
                    {r.feature}
                  </th>
                  <td className="p-4 align-top text-foreground">{r.mboka}</td>
                  <td className="p-4 align-top text-muted-foreground">{r.them}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-180 text-caption leading-relaxed text-muted-foreground">
          {c.sources.length || c.name !== "a traditional bank"
            ? `Based on ${c.name}'s public pages and help centre, checked ${c.checked}. "Not listed" means we could not find it on their public pages. Features change, so check with the provider.`
            : `General practice at commercial banks, as of ${c.checked}. Requirements differ by bank and country, so check with the bank.`}
          {c.sources.length ? (
            <>
              {" "}
              Sources:{" "}
              {c.sources.map((s, i) => (
                <span key={s.url}>
                  {i ? ", " : ""}
                  <a className="text-link underline" href={s.url} rel="noopener nofollow" target="_blank">
                    {s.label}
                  </a>
                </span>
              ))}
              .
            </>
          ) : null}
        </p>
      </Section>
      <Section title="Which one fits your business">
        <div className="grid gap-4 desktop:grid-cols-2">
          <BulletCard title="Choose Mboka if" items={c.chooseMboka} />
          <BulletCard title={`Choose ${c.name} if`} items={c.chooseThem} />
        </div>
      </Section>
      <FaqSection id="comparison-faq" title="Common questions" entries={c.faq} />
      <Section title="Other comparisons and accounts">
        <LinkGrid
          links={[
            ...COMPARISONS.filter((o) => o.slug !== c.slug).map((o) => ({
              label: `Mboka vs ${o.name}`,
              href: `/${o.slug}`,
              detail: o.theirFocus,
            })),
            { label: "Mboka vs Payoneer", href: "/mboka-vs-payoneer", detail: "Marketplace and client payments." },
            { label: "Business accounts", href: "/accounts", detail: "Local and global accounts in your company's name." },
          ]}
        />
      </Section>
    </MarketingShell>
  );
}
