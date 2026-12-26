import { apiEnvelope } from "@/lib/apiClient";

export type AfricaFundStage = "paying" | "converting" | "settled" | "failed";

export type AfricaFund = {
  id: string;
  status: string;
  /** Customer-facing progress; older servers omit it. */
  stage?: AfricaFundStage;
  /** `bridged` = Stellar USDC via CCTP (minutes); `direct` = ledger convert. */
  route?: "direct" | "bridged" | null;
  onramp_merchant_order_id?: number | null;
  stable_account_id: string;
  stable_currency: string;
  fiat_account_id: string;
  fiat_currency: string;
  source_currency?: string | null;
  source_amount?: string | null;
  stable_amount?: string | null;
  fiat_amount?: string | null;
  conversion_id?: string | null;
  failure_reason?: string | null;
};

export type AfricaFundCreateIn = {
  destination_account_id: string;
  stable_account_id: string;
  onramp_merchant_order_id: number;
  source_currency?: string;
  source_amount?: number | string;
  stable_currency?: "USDC" | "USDT";
};

export const fundsApi = {
  registerAfricaToFiat: (payload: AfricaFundCreateIn) =>
    apiEnvelope<AfricaFund>("POST", "/v1/funds/africa-to-fiat", payload),
  get: (fundId: string) => apiEnvelope<AfricaFund>("GET", `/v1/funds/${fundId}`),
};

export function isAfricaFundProcessing(status: string | null | undefined): boolean {
  const s = (status || "").toLowerCase();
  return ["created", "onramp_processing", "awaiting_stable", "converting", "bridging"].includes(s);
}

/**
 * Indicative fiat amount for a stablecoin deposit headed into a fiat account,
 * treating USDC/USDT as USD. `fx.rates[code]` is units of `code` per 1 `base`.
 * Returns null when a rate is missing — never invents one.
 */
export function estimateFiatFromStable(
  stableAmount: string | number | null | undefined,
  fiatCurrency: string | null | undefined,
  fx: { base: string; rates: Record<string, number> } | null | undefined,
): string | null {
  const amount = Number(String(stableAmount ?? "").replace(/,/g, ""));
  const fiat = String(fiatCurrency || "").trim().toUpperCase();
  if (!Number.isFinite(amount) || amount <= 0 || !fiat) return null;
  if (fiat === "USD") return amount.toFixed(2);
  if (!fx?.base) return null;
  const base = fx.base.trim().toUpperCase();
  const perBase = (code: string) => (code === base ? 1 : fx.rates[code]);
  const usd = perBase("USD");
  const target = perBase(fiat);
  if (!usd || !target || !Number.isFinite(usd) || !Number.isFinite(target)) return null;
  return ((amount / usd) * target).toFixed(2);
}

/** Stage from the server, or derived from `status` for older responses. */
export function africaFundStage(fund: Pick<AfricaFund, "status" | "stage">): AfricaFundStage {
  if (fund.stage) return fund.stage;
  const s = (fund.status || "").toLowerCase();
  if (s === "created" || s === "onramp_processing") return "paying";
  if (s === "completed") return "settled";
  if (s === "failed" || s === "partial") return "failed";
  return "converting";
}

export function isAfricaFundTerminal(status: string | null | undefined): boolean {
  const s = (status || "").toLowerCase();
  return ["completed", "failed", "partial"].includes(s);
}

/**
 * Customer copy for an auto-convert's progress. Never the raw server state
 * (H-10 showed "processing: onramp_processing").
 */
export function fundConvertStatusLabel(status: string | null | undefined): string {
  const s = (status || "").toLowerCase();
  if (s === "completed") return "Credited";
  if (isAfricaFundTerminal(s)) return "The conversion did not finish. Your payment is being checked.";
  if (s === "onramp_processing" || s === "created" || s === "") return "Waiting for payment";
  return "Converting";
}
