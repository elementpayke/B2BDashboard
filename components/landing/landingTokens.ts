import { THEME_LANDING_DARK, THEME_LANDING_LIGHT } from "@/lib/theme/tokens.generated";

/**
 * Design tokens for the Mboka homepage (features/marketing/landing). The values live in design/tokens.json under
 * `theme.landing-light` / `theme.landing-dark` — deliberately separate from
 * the dashboard themes: a couple of values (muted2/muted3, the dedicated
 * --landing-bg vs --bg split for the dark "soft panel on black" effect) only
 * exist on this page, so landing tweaks can't drift the rest of the app.
 */
export const LANDING_LIGHT: Record<string, string> = THEME_LANDING_LIGHT;

export const LANDING_DARK: Record<string, string> = THEME_LANDING_DARK;

/** Payouts card corridors — order and flags exactly as designed. */
export const PAYOUT_CORRIDORS = [
  { code: "KES", iso: "ke" },
  { code: "NGN", iso: "ng" },
  { code: "UGX", iso: "ug" },
  { code: "GHS", iso: "gh" },
  { code: "TZS", iso: "tz" },
  { code: "ZAR", iso: "za" },
] as const;

/** Flat fee shown on the calculator — no live per-corridor fee source yet. */
export const PAYOUT_FEE_PERCENT = "0.20%";
