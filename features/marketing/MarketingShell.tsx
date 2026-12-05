import Link from "next/link";
import { ACCOUNT_CURRENCIES } from "./content/accounts";
import { USE_CASES } from "./content/useCases";
import { ELEMENTPAY_URL, SIGNUP_PATH } from "./site";
import { SiteHeader } from "./SiteHeader";
import { ThemeSync } from "./ThemeSync";

/** Header + footer for the public SEO pages (server component). */
export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <div data-slot="marketing-shell" className="flex min-h-dvh flex-col bg-background font-body text-foreground">
      <ThemeSync />
      <SiteHeader />

      <main className="flex-1">{children}</main>

      <footer className="border-t border-border">
        <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 desktop:grid-cols-3 desktop:px-6">
          <FooterColumn
            title="Accounts"
            links={ACCOUNT_CURRENCIES.map((a) => ({ label: `${a.code} account`, href: `/accounts/${a.slug}` }))}
          />
          <FooterColumn
            title="Payments"
            links={[
              { label: "Payout countries", href: "/payouts" },
              ...USE_CASES.map((u) => ({ label: u.title, href: `/use-cases/${u.slug}` })),
            ]}
          />
          <FooterColumn
            title="Mboka"
            links={[
              { label: "Home", href: "/" },
              { label: "Create account", href: SIGNUP_PATH },
              { label: "Sign in", href: "/login" },
              { label: "ElementPay API (for developers)", href: ELEMENTPAY_URL },
            ]}
          />
        </div>
        <p className="mx-auto w-full max-w-content px-4 pb-8 text-caption text-muted-foreground desktop:px-6">
          © 2026 Mboka · A product of ElementPay
        </p>
      </footer>
    </div>
  );
}

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h2 className="text-overline-sm font-bold tracking-overline text-muted-foreground uppercase">{title}</h2>
      <ul className="mt-3 flex list-none flex-col gap-1 p-0">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="inline-flex min-h-11 items-center text-body text-foreground no-underline hover:text-link focus-visible:shadow-focus focus-visible:outline-none"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
