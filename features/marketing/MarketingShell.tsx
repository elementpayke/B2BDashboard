import { SiteFooter } from "./landing/sections/SiteFooter";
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

      <SiteFooter />
    </div>
  );
}
