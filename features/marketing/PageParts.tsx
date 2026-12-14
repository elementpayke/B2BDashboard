import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { Crumb } from "./jsonLd";
import { CONTENT_UPDATED, SIGNUP_PATH } from "./site";

/** Building blocks shared by the account, payout and use-case pages. */

export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-caption text-muted-foreground">
      <ol className="flex list-none flex-wrap items-center gap-1.5 p-0">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.path} className="flex items-center gap-1.5">
              {last ? (
                <span aria-current="page" className="text-foreground">
                  {c.name}
                </span>
              ) : (
                <>
                  <Link
                    href={c.path}
                    className="inline-flex min-h-11 items-center text-muted-foreground no-underline hover:text-link focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    {c.name}
                  </Link>
                  <span aria-hidden>/</span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const UPDATED_LABEL = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
  new Date(`${CONTENT_UPDATED}T00:00:00Z`),
);

/**
 * Page hero: H1, the one-sentence direct answer (the snippet search and AI
 * answers quote) and the primary CTA.
 */
export function PageIntro({
  crumbs,
  eyebrow,
  title,
  quickAnswer,
  intro,
  ctaLabel = "Open a business account",
  updated = UPDATED_LABEL,
}: {
  crumbs: Crumb[];
  eyebrow?: string;
  title: string;
  quickAnswer: string;
  intro?: string;
  ctaLabel?: string;
  updated?: string;
}) {
  return (
    <section className="mx-auto w-full max-w-content px-4 pt-8 pb-8 desktop:px-6">
      <Breadcrumbs crumbs={crumbs} />
      {eyebrow ? (
        <p className="mt-6 text-label tracking-label text-muted-foreground uppercase">{eyebrow}</p>
      ) : null}
      <h1 className="mt-3 max-w-200 font-display text-page leading-tight tracking-display text-foreground desktop:text-hero">
        {title}
      </h1>
      <p className="mt-5 max-w-180 rounded-2xl border border-border bg-card p-5 text-lead leading-relaxed text-foreground">
        {quickAnswer}
      </p>
      {intro ? <p className="mt-4 max-w-180 text-body-lg leading-relaxed text-muted-foreground">{intro}</p> : null}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button asChild className="no-underline">
          <Link href={SIGNUP_PATH}>{ctaLabel}</Link>
        </Button>
        <span className="text-caption text-muted-foreground">Updated {updated}</span>
      </div>
    </section>
  );
}

export function Section({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mx-auto w-full max-w-content px-4 py-8 desktop:px-6", className)}>
      <h2 className="font-display text-page-sm leading-heading tracking-heading text-foreground">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function BulletCard({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-display text-title text-foreground">{title}</h3>
      <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-body leading-relaxed text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function LinkGrid({ links }: { links: { label: string; href: string; detail?: string }[] }) {
  return (
    <ul className="grid list-none grid-cols-1 gap-3 p-0 desktop:grid-cols-3">
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            className="flex min-h-11 flex-col gap-1 rounded-xl border border-border bg-card p-4 text-foreground no-underline hover:border-primary focus-visible:shadow-focus focus-visible:outline-none"
          >
            <span className="font-display text-body-lg font-bold">{l.label}</span>
            {l.detail ? <span className="text-body text-muted-foreground">{l.detail}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
