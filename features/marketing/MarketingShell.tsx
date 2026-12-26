import { SiteFooter } from "./landing/sections/SiteFooter";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { SIGNUP_PATH } from "./site";
import { SiteHeader } from "./SiteHeader";
import { ThemeSync } from "./ThemeSync";

/**
 * Header + footer for the public SEO pages (server component). The footer is
 * the Mboka site design's footer, the same one the homepage uses.
 */
export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="marketing-shell" className="flex min-h-dvh flex-col bg-background font-body text-foreground">
      <ThemeSync />
      <SiteHeader />

      <main className="flex-1">{children}</main>

      <section
        data-slot="signup-cta"
        aria-labelledby="signup-cta-title"
        className="mx-auto w-full max-w-content px-4 py-10 desktop:px-6"
      >
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 desktop:flex-row desktop:items-center desktop:justify-between desktop:p-8">
          <div className="flex flex-col gap-1.5">
            <h2 id="signup-cta-title" className="font-display text-headline font-bold tracking-heading text-foreground">
              Open your business account
            </h2>
            <p className="text-body-lg text-muted-foreground">
              Apply online. Opening is free, and account details are ready within minutes of approval.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button asChild className="rounded-pill px-7 no-underline">
              <Link href={SIGNUP_PATH}>Open an account</Link>
            </Button>
            <Button asChild variant="secondary" className="rounded-pill px-7 no-underline">
              <Link href="/contact">Talk to us</Link>
            </Button>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
