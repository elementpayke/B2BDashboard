import type { Metadata, Viewport } from "next";
import "./globals.css";
import QueryProvider from "@/lib/providers/QueryProvider";
import Script from "next/script";
import { THEME_INIT_SCRIPT } from "@/features/marketing/theme";
import { SITE_URL } from "@/features/marketing/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Mboka — Business",
    template: "%s · Mboka",
  },
  description:
    "Mboka gives companies local and global business accounts, USD virtual cards and fast cross-border payments, in one app.",
  // Search Console / Bing Webmaster ownership tokens (public values). Set the
  // env vars in the deployment; unset → no tag is rendered.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION }
      : undefined,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F4EF" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Public pages set data-theme / color-scheme on <html> before hydration
    // (features/marketing/ThemeInitScript), so those attributes may differ.
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* v2 handoff type stack: Space Grotesk for headings/chrome, DM Sans
            for body and form text, DM Mono for balances and account numbers. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=DM+Sans:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {/* Public site light/dark before first paint (features/marketing/theme.ts). */}
        <Script id="mboka-site-theme" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
