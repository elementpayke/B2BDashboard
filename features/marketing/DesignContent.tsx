import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { CountryAccounts, type CountryAccount } from "./CountryAccounts";
import type { DesignNode } from "./designPages";
import styles from "./DesignContent.module.css";

/**
 * Renders a page from the Mboka site design (content/designPages.json, a
 * sanitised tree of the design's <main>) with the same token styles as the
 * rest of the public site. Each design block (hero, "At a glance", quick
 * answer, tiles, steps, guide, table, FAQ, related links, CTA band) maps to
 * one style here, so every page reads as one site.
 *
 * Links to pages this app doesn't have render as plain text rather than as
 * dead links (`isKnownPath`).
 */
export type RenderContext = {
  isKnownPath: (href: string) => boolean;
  /** Fills the column that held the design's contact form (Contact page only). */
  formSlot?: ReactNode;
  /** Page language; picks the label of the added "Open an account" tile. */
  lang?: "en" | "fr";
};

type El = Exclude<DesignNode, string>;

const has = (n: El, cls: string) => (n.c ?? "").split(" ").includes(cls);
const kids = (n: El) => n.k ?? [];
const els = (n: El) => kids(n).filter((k): k is El => typeof k !== "string");

function textOf(n: DesignNode): string {
  return typeof n === "string" ? n : kids(n).map(textOf).join("");
}

function children(n: El, ctx: RenderContext): ReactNode {
  return kids(n).map((k, i) => <Fragment key={i}>{render(k, ctx)}</Fragment>);
}

function SmartLink({
  href,
  className,
  children: content,
  ctx,
  unlinkedClassName,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  ctx: RenderContext;
  unlinkedClassName?: string;
}) {
  if (/^(https?:|mailto:|tel:)/.test(href)) {
    const external = href.startsWith("http");
    return (
      <a href={href} className={className} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {content}
      </a>
    );
  }
  if (href.startsWith("#") || ctx.isKnownPath(href)) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return <span className={unlinkedClassName ?? className}>{content}</span>;
}

const linkInline = "text-link underline-offset-4 hover:underline focus-visible:shadow-focus focus-visible:outline-none";
const container = "mx-auto w-full max-w-content px-4 desktop:px-6";

function renderHero(n: El, ctx: RenderContext): ReactNode {
  const copy = els(n).find((e) => has(e, "copy"));
  const glance = els(n).find((e) => e.t === "aside");
  // The design nests later sections inside the hero on some pages; render them after it.
  const rest = els(n).filter((e) => e !== copy && e !== glance);
  return (
    <>
      <section className={cn(container, "grid gap-8 pt-4 pb-8 desktop:grid-cols-[minmax(0,1fr)_minmax(0,380px)] desktop:items-start")}>
        {copy ? <div className="flex flex-col gap-4">{children(copy, ctx)}</div> : null}
        {glance ? render(glance, ctx) : null}
      </section>
      {rest.map((r, i) => (
        <Fragment key={i}>{render(r, ctx)}</Fragment>
      ))}
    </>
  );
}

function renderFaq(n: El, ctx: RenderContext): ReactNode {
  const header = els(n).find((e) => e.t === "header");
  const qs = els(n).find((e) => has(e, "qs"));
  return (
    <div>
      {header ? render(header, ctx) : null}
      <div className="mt-5 flex flex-col gap-3">
        {(qs ? els(qs) : []).map((d, i) => {
          const summary = els(d).find((e) => e.t === "summary");
          const answer = els(d).filter((e) => e.t !== "summary");
          const question = summary ? kids(summary).filter((k) => !(typeof k !== "string" && has(k, "plus"))) : [];
          return (
            <details key={i} open={i === 0} className="group rounded-2xl border border-border bg-card px-5 open:pb-5">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-body-lg text-foreground focus-visible:shadow-focus focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                <span>{question.map((q, j) => <Fragment key={j}>{render(q, ctx)}</Fragment>)}</span>
                <span aria-hidden className="text-muted-foreground transition-transform duration-200 ease-standard group-open:rotate-45 motion-reduce:transition-none">
                  +
                </span>
              </summary>
              <div className="flex flex-col gap-3 text-body leading-relaxed text-muted-foreground">
                {answer.map((a, j) => <Fragment key={j}>{render(a, ctx)}</Fragment>)}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

function renderBand(n: El, ctx: RenderContext): ReactNode {
  const [copy, tiles] = els(n);
  return (
    <div className={styles.band}>
      <div className={styles.copy}>{copy ? children(copy, ctx) : null}</div>
      <div className={styles.tiles}>
        {/* Self-serve onboarding: every talk-to-us band leads with signup. */}
        <SmartLink ctx={ctx} href="/signup" className={cn(styles.tile, styles.t0)}>
          <span>{ctx.lang === "fr" ? "Ouvrir un compte" : "Open an account"}</span>
          <span aria-hidden="true">→</span>
        </SmartLink>
        {(tiles ? els(tiles) : []).map((t, i) => (
          <SmartLink key={i} ctx={ctx} href={t.a?.href ?? "#"} className={cn(styles.tile, has(t, "t1") ? styles.t1 : styles.t2)}>
            {children(t, ctx)}
          </SmartLink>
        ))}
      </div>
    </div>
  );
}

/** Design photo (figure.ph): image with the caption laid over its bottom-left corner. */
function renderPhoto(n: El, ctx: RenderContext): ReactNode {
  const frame = els(n).find((e) => e.t === "div");
  const img = frame ? els(frame).find((e) => e.t === "img") : undefined;
  const caption = frame ? els(frame).find((e) => e.t === "span") : undefined;
  const credit = els(n).find((e) => e.t === "figcaption");
  return (
    <figure className={cn(container, styles.photo)}>
      <div className={styles.frame}>
        {img ? render(img, ctx) : null}
        <div className={styles.tint} aria-hidden="true" />
        <div className={styles.grain} aria-hidden="true" />
        {caption ? <span className={styles.caption}>{children(caption, ctx)}</span> : null}
      </div>
      {credit ? <figcaption className={styles.credit}>{children(credit, ctx)}</figcaption> : null}
    </figure>
  );
}

const isFlagImg = (e: El) => e.t === "img" && (e.a?.src ?? "").includes("/flags/");

/**
 * Country / currency tile (accounts by country): the flag at its real
 * proportions beside the country and currency. Links to the account page
 * when Mboka has one for that currency (those come with local bank details).
 */
function renderCountryTile(n: El, ctx: RenderContext): ReactNode {
  const img = els(n).find(isFlagImg);
  const body = els(n).find((e) => e.t === "span");
  const [name, currency] = body ? els(body).map(textOf) : [textOf(n), ""];
  const code = /^\/open-a-([a-z]{3})-account$/.exec(n.a?.href ?? "")?.[1];
  const accountPath = code ? `/accounts/${code}` : "";
  const linked = Boolean(accountPath) && ctx.isKnownPath(accountPath);
  const tile = "flex min-h-16 items-center gap-3.5 rounded-xl border border-border bg-card px-4 py-3 text-foreground";
  const content = (
    <>
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element -- static design asset with fixed size
        <img
          src={img.a?.src ?? ""}
          alt=""
          width={28}
          height={20}
          loading="lazy"
          decoding="async"
          className="h-5 w-7 shrink-0 rounded-xs object-cover shadow-hairline"
        />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <strong className="truncate font-display text-body-lg font-bold">{name}</strong>
        <span className="truncate text-caption text-muted-foreground">{currency}</span>
      </span>
      {linked ? (
        <span className="shrink-0 rounded-pill bg-accent px-2.5 py-1 text-caption font-semibold text-accent-foreground">
          Local details <span aria-hidden>→</span>
        </span>
      ) : null}
    </>
  );
  return linked ? (
    <Link
      href={accountPath}
      className={cn(tile, "no-underline transition-colors duration-150 ease-standard hover:border-primary focus-visible:shadow-focus focus-visible:outline-none")}
    >
      {content}
    </Link>
  ) : (
    <div className={tile}>{content}</div>
  );
}

/**
 * Local bank details per currency. Must match the rails Mboka provisions
 * (Mboka-Backend app/services/deposit_accounts/supported_rails.py, plus the
 * built-in USD and EUR accounts); other currencies are balance accounts.
 */
const LOCAL_DETAILS: Record<string, string[]> = {
  USD: ["US account details"],
  EUR: ["IBAN"],
  GBP: ["Account number", "Sort code"],
  CAD: ["Interac"],
  AED: ["Account number", "IBAN"],
  MXN: ["CLABE", "SPEI"],
  KES: ["Account number"],
  NGN: ["Account number"],
  GHS: ["Account number", "Bank code"],
};

/** The "Accounts by region" section as data for the filterable card grid. */
function countryAccounts(section: El, ctx: RenderContext): CountryAccount[] {
  const out: CountryAccount[] = [];
  const visit = (n: El) => {
    const label = els(n).find((e) => has(e, "eb"));
    const grid = els(n).find((e) => els(e).length > 0 && els(e).every((c) => c.t === "a" && els(c).some(isFlagImg)));
    if (label && grid) {
      for (const tile of els(grid)) {
        const img = els(tile).find(isFlagImg);
        const body = els(tile).find((e) => e.t === "span");
        const [name = "", line = ""] = body ? els(body).map(textOf) : [];
        const [code = "", currency = ""] = line.split("·").map((v) => v.trim());
        const path = `/accounts/${code.toLowerCase()}`;
        out.push({
          name,
          region: textOf(label),
          code,
          currency,
          flagSrc: img?.a?.src ?? "",
          details: LOCAL_DETAILS[code] ?? [],
          href: ctx.isKnownPath(path) ? path : undefined,
        });
      }
      return;
    }
    els(n).forEach(visit);
  };
  visit(section);
  return out;
}

/** Blog index cards: image + category/read time + title + summary. */
function renderCard(n: El, ctx: RenderContext): ReactNode {
  const img = els(n).find((e) => e.t === "img");
  const body = els(n).find((e) => e.t === "span");
  return (
    <SmartLink
      ctx={ctx}
      href={n.a?.href ?? "#"}
      className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground no-underline hover:border-primary focus-visible:shadow-focus focus-visible:outline-none"
      unlinkedClassName="flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground"
    >
      {img ? render(img, ctx) : null}
      {body ? (
        <span className="flex flex-col gap-2 p-4 [&>b]:font-display [&>b]:text-title [&>span:first-child]:text-caption [&>span:first-child]:text-muted-foreground [&>span:last-child]:text-body [&>span:last-child]:text-muted-foreground">
          {children(body, ctx)}
        </span>
      ) : null}
    </SmartLink>
  );
}

export function render(n: DesignNode, ctx: RenderContext): ReactNode {
  if (typeof n === "string") return n;
  // The design's post-submit message belongs to its contact form, which isn't carried over.
  if (n.a?.id === "mbk-done") return null;

  switch (n.t) {
    case "section": {
      if (has(n, "hero")) return renderHero(n, ctx);
      const first = els(n)[0];
      if (first && has(first, "band")) {
        return <section className={cn(container, "py-8")}>{renderBand(first, ctx)}</section>;
      }
      if (n.a?.["aria-label"] === "Accounts by region") {
        const accounts = countryAccounts(n, ctx);
        if (accounts.length) {
          return (
            <section className={cn(container, "py-8")} aria-label="Accounts by region">
              <CountryAccounts accounts={accounts} />
            </section>
          );
        }
      }
      return (
        <section
          className={cn(container, "py-8")}
          aria-labelledby={n.a?.["aria-labelledby"]}
          aria-label={n.a?.["aria-label"]}
          id={n.a?.id}
        >
          {children(n, ctx)}
        </section>
      );
    }
    case "header":
      return <header className="mb-5 flex max-w-200 flex-col gap-2">{children(n, ctx)}</header>;
    case "div": {
      if (has(n, "w")) return <div className={cn(container, "py-8")}>{children(n, ctx)}</div>;
      if (has(n, "short"))
        return (
          <div className="rounded-2xl border border-border bg-card p-5 [&_h2]:text-label [&_h2]:font-body [&_h2]:font-bold [&_h2]:tracking-label [&_h2]:text-muted-foreground [&_h2]:uppercase [&_p]:mt-2 [&_p]:text-lead [&_p]:leading-relaxed [&_p]:text-foreground">
            {children(n, ctx)}
          </div>
        );
      if (has(n, "grid")) return <div className="grid gap-4 desktop:grid-cols-2">{children(n, ctx)}</div>;
      if (has(n, "tile"))
        return (
          <div className="rounded-2xl border border-border bg-card p-5 [&_h3]:font-display [&_h3]:text-title [&_h3]:text-foreground [&_p]:mt-2 [&_p]:text-body [&_p]:leading-relaxed [&_p]:text-muted-foreground">
            {children(n, ctx)}
          </div>
        );
      if (has(n, "faq")) return renderFaq(n, ctx);
      if (has(n, "rel"))
        return (
          <div className="grid grid-cols-1 gap-3 desktop:grid-cols-3">
            {els(n).map((a, i) => (
              <SmartLink
                key={i}
                ctx={ctx}
                href={a.a?.href ?? "#"}
                className="flex min-h-11 flex-col gap-1 rounded-xl border border-border bg-card p-4 text-body text-muted-foreground no-underline hover:border-primary focus-visible:shadow-focus focus-visible:outline-none [&_b]:font-display [&_b]:text-body-lg [&_b]:text-foreground"
                unlinkedClassName="flex min-h-11 flex-col gap-1 rounded-xl border border-border bg-card p-4 text-body text-muted-foreground [&_b]:font-display [&_b]:text-body-lg [&_b]:text-foreground"
              >
                {children(a, ctx)}
              </SmartLink>
            ))}
          </div>
        );
      if (has(n, "tbl"))
        return <div className="overflow-x-auto rounded-2xl border border-border bg-card">{children(n, ctx)}</div>;
      if (has(n, "ctas")) return <div className="flex flex-wrap gap-3">{children(n, ctx)}</div>;
      if (has(n, "panel"))
        return <div className="grid gap-8 rounded-3xl border border-border bg-card p-6 desktop:grid-cols-2 desktop:p-8">{children(n, ctx)}</div>;
      const childEls = els(n);
      // The column that held the design's contact form (only its success message survives extraction).
      if (childEls.length > 0 && childEls.every((c) => c.a?.id === "mbk-done")) return ctx.formSlot ?? null;
      // Country grids: every child is a link with a flag.
      if (childEls.length > 0 && childEls.every((c) => c.t === "a" && els(c).some(isFlagImg))) {
        return (
          <div className="grid grid-cols-1 gap-3 desktop:grid-cols-3">
            {childEls.map((c, i) => (
              <Fragment key={i}>{renderCountryTile(c, ctx)}</Fragment>
            ))}
          </div>
        );
      }
      // Blog grids: a div whose children are all cards.
      if (childEls.length > 0 && childEls.every((c) => c.t === "a" && els(c).some((x) => x.t === "img"))) {
        return (
          <div className="grid gap-4 desktop:grid-cols-3">
            {childEls.map((c, i) => (
              <Fragment key={i}>{renderCard(c, ctx)}</Fragment>
            ))}
          </div>
        );
      }
      return <div className="flex flex-col gap-3">{children(n, ctx)}</div>;
    }
    case "aside":
      return (
        <aside className="rounded-2xl border border-border bg-card p-5" aria-labelledby={n.a?.["aria-labelledby"]}>
          {children(n, ctx)}
        </aside>
      );
    case "figure":
      if (has(n, "ph")) return renderPhoto(n, ctx);
      return <figure className={cn(container, "py-4")}>{children(n, ctx)}</figure>;
    case "figcaption":
      return <figcaption className="mt-2 text-caption text-muted-foreground">{children(n, ctx)}</figcaption>;
    case "img": {
      const src = n.a?.src;
      if (!src) return null;
      const isFlag = src.includes("/flags/");
      return (
        // eslint-disable-next-line @next/next/no-img-element -- static design assets, sized by width/height
        <img
          src={src}
          alt={n.a?.alt ?? ""}
          width={n.a?.width ? Number(n.a.width) : undefined}
          height={n.a?.height ? Number(n.a.height) : undefined}
          loading="lazy"
          decoding="async"
          className={isFlag ? "inline-block h-4 w-auto rounded-xs align-middle" : "h-auto w-full rounded-2xl object-cover"}
        />
      );
    }
    case "h1":
      return (
        <h1 id={n.a?.id} className="font-display text-page leading-tight tracking-display text-foreground desktop:text-hero">
          {children(n, ctx)}
        </h1>
      );
    case "h2":
      return (
        <h2 id={n.a?.id} className="font-display text-page-sm leading-heading tracking-heading text-foreground">
          {children(n, ctx)}
        </h2>
      );
    case "h3":
      return <h3 className="mt-4 font-display text-title text-foreground first:mt-0">{children(n, ctx)}</h3>;
    case "p": {
      if (has(n, "sub")) return <p className="max-w-180 text-lead leading-relaxed text-muted-foreground">{children(n, ctx)}</p>;
      if (has(n, "lead")) return <p className="max-w-180 text-body-lg leading-relaxed text-muted-foreground">{children(n, ctx)}</p>;
      if (has(n, "glance-t"))
        return (
          <p id={n.a?.id} className="text-label font-bold tracking-label text-muted-foreground uppercase">
            {children(n, ctx)}
          </p>
        );
      return <p className="max-w-180 text-body leading-relaxed text-muted-foreground">{children(n, ctx)}</p>;
    }
    case "span":
      if (has(n, "eb")) return <span className="text-label font-bold tracking-label text-muted-foreground uppercase">{children(n, ctx)}</span>;
      if (has(n, "sr")) return <span className="sr-only">{children(n, ctx)}</span>;
      return <span>{children(n, ctx)}</span>;
    case "a": {
      const href = n.a?.href ?? "#";
      if (has(n, "btn")) {
        return (
          <SmartLink
            ctx={ctx}
            href={href}
            className={cn(buttonVariants({ variant: has(n, "ghost") ? "secondary" : "primary" }), "no-underline")}
          >
            {children(n, ctx)}
          </SmartLink>
        );
      }
      return (
        <SmartLink ctx={ctx} href={href} className={linkInline}>
          {children(n, ctx)}
        </SmartLink>
      );
    }
    case "b":
    case "strong":
      return <strong className="font-bold text-foreground">{children(n, ctx)}</strong>;
    case "em":
      return <em>{children(n, ctx)}</em>;
    case "br":
      return <br />;
    case "ul":
      return <ul className="flex list-disc flex-col gap-2 pl-5 text-body leading-relaxed text-muted-foreground">{children(n, ctx)}</ul>;
    case "ol":
      if (has(n, "steps"))
        return (
          <ol className="grid list-none gap-4 p-0 desktop:grid-cols-2">
            {els(n).map((li, i) => (
              <li
                key={i}
                className="rounded-2xl border border-border bg-card p-5 [&_h3]:font-display [&_h3]:text-title [&_h3]:text-foreground [&_p]:mt-2 [&_p]:text-body [&_p]:leading-relaxed [&_p]:text-muted-foreground"
              >
                <span className="text-label font-bold tracking-label text-muted-foreground uppercase">Step {i + 1}</span>
                <div className="mt-2">{children(li, ctx)}</div>
              </li>
            ))}
          </ol>
        );
      return <ol className="flex list-decimal flex-col gap-2 pl-5 text-body leading-relaxed text-muted-foreground">{children(n, ctx)}</ol>;
    case "li":
      return <li>{children(n, ctx)}</li>;
    case "dl":
      return (
        <dl className="mt-3 flex flex-col divide-y divide-border">
          {els(n).map((row, i) =>
            row.t === "div" ? (
              // Keeps the row's id: glossary A–Z links jump to #kyb, #iban …
              <div key={i} id={row.a?.id} className="flex scroll-mt-24 items-baseline justify-between gap-4 py-2">
                {children(row, ctx)}
              </div>
            ) : (
              <Fragment key={i}>{render(row, ctx)}</Fragment>
            ),
          )}
        </dl>
      );
    case "dt":
      return <dt className="text-body text-muted-foreground">{children(n, ctx)}</dt>;
    case "dd":
      return <dd className="text-right text-body font-bold text-foreground">{children(n, ctx)}</dd>;
    case "table":
      return <table className="w-full min-w-table border-collapse text-body">{children(n, ctx)}</table>;
    case "caption":
      return <caption className={has(n, "sr") ? "sr-only" : "p-4 text-left text-caption text-muted-foreground"}>{children(n, ctx)}</caption>;
    case "thead":
      return <thead>{children(n, ctx)}</thead>;
    case "tbody":
      return <tbody>{children(n, ctx)}</tbody>;
    case "tr":
      return <tr className="border-b border-border last:border-b-0">{children(n, ctx)}</tr>;
    case "th":
      return (
        <th scope={(n.a?.scope as "row" | "col" | undefined) ?? undefined} className="p-4 text-left align-top font-bold text-foreground">
          {children(n, ctx)}
        </th>
      );
    case "td":
      return <td className="p-4 align-top text-muted-foreground">{children(n, ctx)}</td>;
    case "details":
    case "summary":
      // Only expected inside .faq (handled there); render plainly if found elsewhere.
      return <div>{children(n, ctx)}</div>;
    default:
      return <>{children(n, ctx)}</>;
  }
}

export function DesignContent({ nodes, ctx }: { nodes: DesignNode[]; ctx: RenderContext }) {
  return (
    <div data-slot="design-content">
      {nodes.map((n, i) => (
        <Fragment key={i}>{render(n, ctx)}</Fragment>
      ))}
    </div>
  );
}

export { textOf };
