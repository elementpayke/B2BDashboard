/** Homepage rate calculator settings (features/marketing/landing/RateCalculator). The
 * homepage palette lives in design/tokens.json theme.landing-* (`.landing-theme`). */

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
