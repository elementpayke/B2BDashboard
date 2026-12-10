import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { isKnownPath } from "../designPages";

/**
 * Internal link from the site design. Pages this app serves become
 * next/link; pages it doesn't serve yet render as plain text in the same
 * style instead of a dead link (same rule as DesignContent).
 */
export function SiteLink({
  href,
  className,
  children,
  ...rest
}: { href: string; className?: string; children?: ReactNode } & Omit<ComponentProps<"a">, "href">) {
  if (isKnownPath(href)) {
    return (
      <Link href={href} className={className} {...rest}>
        {children}
      </Link>
    );
  }
  return <span className={className}>{children}</span>;
}
