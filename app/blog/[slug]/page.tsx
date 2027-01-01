import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaqSection } from "@/features/marketing/FaqSection";
import { JsonLd } from "@/features/marketing/JsonLd";
import { MarketingShell } from "@/features/marketing/MarketingShell";
import { LinkGrid, PageIntro, Section } from "@/features/marketing/PageParts";
import { BLOG_POSTS, findBlogPost } from "@/features/marketing/content/blog";
import { DesignPageView, designPageMetadata } from "@/features/marketing/DesignPageView";
import { designBlogPosts, findDesignPage } from "@/features/marketing/designPages";
import { articleJsonLd, breadcrumbJsonLd } from "@/features/marketing/jsonLd";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  // Hand-written posts (content/blog.ts) win; the rest come from the site design.
  const own = new Set(BLOG_POSTS.map((p) => p.slug));
  const design = designBlogPosts().map((p) => p.slug.slice("blog/".length));
  return [...own, ...design.filter((slug) => !own.has(slug))].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = findBlogPost(slug);
  if (!post) {
    const design = findDesignPage(`blog/${slug}`);
    return design ? designPageMetadata(design) : {};
  }
  const path = `/blog/${post.slug}`;
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: path },
    openGraph: {
      title: `${post.title} · Mboka`,
      description: post.description,
      url: path,
      type: "article",
      publishedTime: post.published,
    },
  };
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = findBlogPost(slug);
  if (!post) {
    const design = findDesignPage(`blog/${slug}`);
    if (!design) notFound();
    return <DesignPageView page={design} />;
  }
  const path = `/blog/${post.slug}`;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
    { name: post.title, path },
  ];

  return (
    <MarketingShell>
      <JsonLd
        data={[
          breadcrumbJsonLd(crumbs),
          articleJsonLd({ title: post.title, description: post.description, path, published: post.published }),
        ]}
      />
      <PageIntro
        crumbs={crumbs}
        eyebrow={post.category}
        title={post.title}
        quickAnswer={post.quickAnswer}
        updated={DATE.format(new Date(`${post.published}T00:00:00Z`))}
      />
      <article>
        {post.sections.map((s) => (
          <Section key={s.heading} title={s.heading}>
            <div className="flex max-w-180 flex-col gap-4 text-body-lg leading-relaxed text-muted-foreground">
              {s.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {s.bullets ? (
                <ul className="flex list-disc flex-col gap-2 pl-5">
                  {s.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Section>
        ))}
      </article>
      <FaqSection id="post-faq" title="Common questions" entries={post.faq} />
      <Section title="Related">
        <LinkGrid links={post.related} />
      </Section>
    </MarketingShell>
  );
}
