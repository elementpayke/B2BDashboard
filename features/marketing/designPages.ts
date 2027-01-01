import raw from "./content/designPages.json";
import type { FaqEntry } from "./jsonLd";
import { BLOG_POSTS } from "./content/blog";
import { staticPublicPages, type PublicPage } from "./pages";

/**
 * Pages from the Mboka site design (Claude Design project "ElementPay
 * Dashboard preparation", mboka-site/preview/<slug>/index.html), extracted
 * into a sanitised node tree by a one-off script: copy is the design's,
 * word for word; scripts, forms and external images are dropped.
 */
export type DesignNode =
  | string
  | { t: string; c?: string; a?: Record<string, string>; k?: DesignNode[] };

export type DesignPage = {
  slug: string;
  title: string;
  description: string;
  crumbs: string[];
  hasContactForm: boolean;
  main: DesignNode[];
  /** Blog posts only: the design's datePublished (YYYY-MM-DD). */
  published?: string;
};

export const DESIGN_PAGES = raw as DesignPage[];

/** Design blog posts, served at /blog/<slug> by app/blog/[slug]. */
export function designBlogPosts(): DesignPage[] {
  return DESIGN_PAGES.filter((p) => p.slug.startsWith("blog/"));
}

export function findDesignPage(slug: string): DesignPage | undefined {
  return DESIGN_PAGES.find((p) => p.slug === slug);
}

const KNOWN_PATHS = new Set<string>([
  ...staticPublicPages().map((p) => p.path),
  ...DESIGN_PAGES.map((p) => `/${p.slug}`),
  "/login",
  "/signup",
]);

/** True when this app serves the path — links elsewhere render as plain text. */
export function isKnownPath(href: string): boolean {
  const path = href.split(/[?#]/)[0] || "/";
  if (KNOWN_PATHS.has(path)) return true;
  // Payout country pages come from live coverage, not a fixed list.
  return /^\/payouts\/[a-z0-9-]+$/.test(path);
}

type El = Exclude<DesignNode, string>;

function text(n: DesignNode): string {
  return typeof n === "string" ? n : (n.k ?? []).map(text).join("");
}

function walk(nodes: DesignNode[], visit: (n: El) => void) {
  for (const n of nodes) {
    if (typeof n === "string") continue;
    visit(n);
    walk(n.k ?? [], visit);
  }
}

/** The page's FAQ (details.q) as question/answer pairs, for FAQPage data. */
export function designFaq(page: DesignPage): FaqEntry[] {
  const out: FaqEntry[] = [];
  walk(page.main, (n) => {
    if (n.t !== "details") return;
    const kids = (n.k ?? []).filter((k): k is El => typeof k !== "string");
    const summary = kids.find((k) => k.t === "summary");
    const question = summary
      ? (summary.k ?? [])
          .filter((k) => typeof k === "string" || !(k.c ?? "").includes("plus"))
          .map(text)
          .join("")
          .trim()
      : "";
    const answer = kids
      .filter((k) => k.t !== "summary")
      .map(text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (question && answer) out.push({ question, answer });
  });
  return out;
}

/** The page's H1 text (for breadcrumbs when the design has none). */
export function designH1(page: DesignPage): string {
  let h1 = "";
  walk(page.main, (n) => {
    if (!h1 && n.t === "h1") h1 = text(n).trim();
  });
  return h1;
}

/** The design pages as sitemap / llms.txt entries. */
export function designPublicPages(): PublicPage[] {
  // A design blog post already covered by a hand-written one isn't listed twice.
  const own = new Set(BLOG_POSTS.map((b) => `blog/${b.slug}`));
  return DESIGN_PAGES.filter((p) => !own.has(p.slug)).map((p) => ({
    path: `/${p.slug}`,
    title: p.title,
    summary: p.description,
    section: "Site" as const,
  }));
}
