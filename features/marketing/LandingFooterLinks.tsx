import Link from "next/link";
import { LANDING_FOOTER_LINKS } from "./content/footerLinks";

/** Crawlable links from the landing footer into the public SEO pages. */
export function LandingFooterLinks() {
  return (
    <nav data-slot="landing-footer-links" aria-label="Explore Mboka">
      <ul className="flex list-none flex-wrap gap-x-4 p-0">
        {LANDING_FOOTER_LINKS.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="inline-flex min-h-11 items-center text-caption text-muted-foreground no-underline hover:text-foreground focus-visible:shadow-focus focus-visible:outline-none"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
