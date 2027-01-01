// Pure, server-safe (used by app/dashboard/[[...screen]]/page.tsx). The
// client-side sync hook lives in ./useDashboardUrlSync.ts.
import type { DashboardScreen } from "./navConfig";

/**
 * URL ↔ dashboard screen mapping. Gives every top-level screen a real,
 * shareable URL (`/dashboard/transactions`) while DashboardApp keeps its
 * in-memory `state.screen`. Money flows (send, convert, …) need context to
 * render, so they stay unroutable — the URL stays on the screen they were
 * opened from. An account detail page is the exception: its context is just
 * the account, so it gets `/dashboard/accounts/<kind>-<account id>` (see
 * `accountPathSegment`).
 */
export const DASHBOARD_ROUTES = {
  home: "/dashboard",
  wallets: "/dashboard/accounts",
  cards: "/dashboard/cards",
  transactions: "/dashboard/transactions",
  payouts: "/dashboard/payouts",
  recipients: "/dashboard/recipients",
  invoices: "/dashboard/invoices",
  paymentLinks: "/dashboard/payment-links",
  reports: "/dashboard/reports",
  verification: "/dashboard/verification",
  team: "/dashboard/team",
  billing: "/dashboard/billing",
  developer: "/dashboard/developers",
} as const satisfies Partial<Record<DashboardScreen, string>>;

export type RoutableScreen = keyof typeof DASHBOARD_ROUTES;

export function pathForScreen(screen: string): string | null {
  return (DASHBOARD_ROUTES as Record<string, string>)[screen] ?? null;
}

export function screenForPath(pathname: string): RoutableScreen | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  for (const [screen, path] of Object.entries(DASHBOARD_ROUTES)) {
    if (path === clean) return screen as RoutableScreen;
  }
  return null;
}

/** `[[...screen]]` segments → screen, or null for an unknown URL (→ 404). */
export function screenForSegments(segments: string[] | undefined): RoutableScreen | null {
  return screenForPath(`/dashboard${segments?.length ? `/${segments.join("/")}` : ""}`);
}

/**
 * Where a URL points: a top-level screen, or one account's detail page.
 * `selectedAcctKey` is the key the dashboard already selects accounts by
 * (`fiat:<account id>` / `stablecoin:<account id>`) — the partner's opaque
 * account id, never an IBAN or account number.
 */
export type DashboardRoute =
  | { screen: RoutableScreen; selectedAcctKey?: undefined }
  | { screen: "accountDetail"; selectedAcctKey: string };

const ACCOUNT_KEY_RE = /^(fiat|stablecoin)[-:](.+)$/;

/** `fiat:abc-123` → `fiat-abc-123` (no `:` in the path), or null if not an account key. */
export function accountPathSegment(acctKey: string | null | undefined): string | null {
  const m = ACCOUNT_KEY_RE.exec(String(acctKey ?? "").trim());
  return m && m[2].trim() ? `${m[1]}-${m[2]}` : null;
}

/** `fiat-abc-123` (or `fiat:abc-123`) → `fiat:abc-123`, or null. */
export function accountKeyForSegment(segment: string | null | undefined): string | null {
  let raw = String(segment ?? "");
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const m = ACCOUNT_KEY_RE.exec(raw.trim());
  return m && m[2].trim() ? `${m[1]}:${m[2]}` : null;
}

export function pathForRoute(screen: string, acctKey?: string | null): string | null {
  if (screen === "accountDetail") {
    const seg = accountPathSegment(acctKey);
    return seg ? `${DASHBOARD_ROUTES.wallets}/${seg}` : null;
  }
  return pathForScreen(screen);
}

export function routeForPath(pathname: string): DashboardRoute | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const screen = screenForPath(clean);
  if (screen) return { screen };
  const prefix = `${DASHBOARD_ROUTES.wallets}/`;
  if (!clean.startsWith(prefix)) return null;
  const rest = clean.slice(prefix.length);
  if (rest.includes("/")) return null;
  const selectedAcctKey = accountKeyForSegment(rest);
  return selectedAcctKey ? { screen: "accountDetail", selectedAcctKey } : null;
}

/** `[[...screen]]` segments → route (screen + account), or null (→ 404). */
export function routeForSegments(segments: string[] | undefined): DashboardRoute | null {
  if (segments?.length === 2 && segments[0] === "accounts") {
    const selectedAcctKey = accountKeyForSegment(segments[1]);
    return selectedAcctKey ? { screen: "accountDetail", selectedAcctKey } : null;
  }
  const screen = screenForSegments(segments);
  return screen ? { screen } : null;
}
