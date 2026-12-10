import { cn } from "@/lib/utils";
import { JsonLd } from "./JsonLd";
import { faqPageJsonLd, type FaqEntry } from "./jsonLd";

/**
 * Question-and-answer block. Each answer leads with a direct, self-contained
 * sentence so search snippets and AI answers can quote it as-is. Uses native
 * <details>, so it works without JavaScript and every answer is in the HTML.
 * The FAQPage structured data is built from the same entries, so the visible
 * copy and the markup can't drift apart.
 */
export function FaqSection({
  id = "faq",
  title = "Questions businesses ask",
  entries,
  className,
}: {
  id?: string;
  title?: string;
  entries: FaqEntry[];
  className?: string;
}) {
  const headingId = `${id}-heading`;
  return (
    <section
      data-slot="faq-section"
      id={id}
      aria-labelledby={headingId}
      className={cn("mx-auto w-full max-w-content px-4 py-8 desktop:px-6", className)}
    >
      <JsonLd data={faqPageJsonLd(entries)} />
      <h2 id={headingId} className="font-display text-page-sm leading-heading tracking-heading text-foreground desktop:text-page">
        {title}
      </h2>
      <div className="mt-6 flex flex-col gap-3">
        {entries.map((entry, i) => (
          <details
            key={entry.question}
            open={i === 0}
            className="group rounded-2xl border border-border bg-card px-5 open:pb-5"
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-body-lg text-foreground focus-visible:shadow-focus focus-visible:outline-none [&::-webkit-details-marker]:hidden">
              {/* Plain text: a heading inside <summary> (a button) breaks its accessible name. */}
              <span>{entry.question}</span>
              <span
                aria-hidden
                className="text-muted-foreground transition-transform duration-200 ease-standard group-open:rotate-45 motion-reduce:transition-none"
              >
                +
              </span>
            </summary>
            <p className="max-w-160 text-body leading-relaxed text-muted-foreground">{entry.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
