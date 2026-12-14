const STELLAR_NETWORK_KEYS = new Set(["STELLAR", "STELLAR_PUBLIC", "STELLAR_TESTNET"]);

/**
 * Allowlisted non-USDC assets that can be opened on Stellar for demo / staged
 * rollout flows. Deposits on these rails still settle as USDC.
 */
export const STELLAR_STABLE_ALLOWLIST = ["USDT", "EURC"] as const;

export const SHOW_STELLAR_LIQUIDITY_PANEL = true;

/**
 * Default-on for the SCF demo branch. Flip to false to keep the old waitlist
 * panel without deleting the wizard.
 */
export const STELLAR_BULK_PAYOUTS_ENABLED = true;

/**
 * Mixed-rail bulk payouts (Stellar + mobile money in one CSV). When true, the
 * Bulk payouts tile opens PayoutBatchWizard and Transactions→Batches reads
 * from /v1/payouts. Flip false to instantly revert to Stellar-only.
 *
 * Off: Mboka-Backend has no /v1/payouts/batches/* route (only
 * /v1/disbursements/stellar/{preview,confirm} is implemented — see
 * app/routes/disbursements.py and docs/api-contract.md), so PayoutBatchWizard's
 * preview call 404s in production. Flip back to true once that route ships.
 */
export const MIXED_RAIL_BULK_PAYOUTS_ENABLED = false;

/**
 * Send to many (features/payouts): pay a payroll file or a list of people the
 * way Send pays one, from any ready account (USDC · Stellar by default, USDT
 * on Base/Polygon, fiat). Replaces the Bulk modal with a Payouts screen.
 * Needs Mboka's v2 payout-batch routes (preview with prices, exports,
 * receipts). Set NEXT_PUBLIC_SEND_TO_MANY=1 to turn it on.
 */
export const SEND_TO_MANY_ENABLED = process.env.NEXT_PUBLIC_SEND_TO_MANY === "1";

/**
 * Redesigned batch payouts ("payout runs", features/payouts): a Payouts screen
 * with a run builder, run tracking and export. Replaces the Bulk modal when on.
 * Uses /v1/payouts/batches/* (Mboka-Backend app/routes/payout_batches.py), so
 * only enable it on environments whose Mboka serves those routes.
 * Set NEXT_PUBLIC_PAYOUT_RUNS=1 to turn it on.
 *
 * Superseded by send to many (SEND_TO_MANY_ENABLED), which now owns the
 * Payouts screen and nav item. The run builder code (RunBuilder, RunsList,
 * lib/services/payoutRuns) is kept but no longer mounted.
 */
export const PAYOUT_RUNS_ENABLED = process.env.NEXT_PUBLIC_PAYOUT_RUNS === "1";

export function isStellarNetworkKey(network: string | null | undefined): boolean {
  return STELLAR_NETWORK_KEYS.has((network || "").trim().toUpperCase());
}

export function isAllowlistedStellarStable(currency: string | null | undefined): boolean {
  const code = (currency || "").trim().toUpperCase();
  return STELLAR_STABLE_ALLOWLIST.includes(
    code as (typeof STELLAR_STABLE_ALLOWLIST)[number],
  );
}

export function settlesAsUsdcOnStellar(
  currency: string | null | undefined,
  network: string | null | undefined,
): boolean {
  const code = (currency || "").trim().toUpperCase();
  return code !== "USDC" && isStellarNetworkKey(network) && isAllowlistedStellarStable(code);
}
