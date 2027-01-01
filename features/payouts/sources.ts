/**
 * Accounts a payment to many people can be paid from: every ready stablecoin
 * account (USDC · Stellar, USDT · Base/Polygon …) and every ready fiat account.
 * USDC on Stellar comes first and is the default when the user doesn't choose.
 */
import { pickAvailableBalance } from "@/lib/services/balances";
import { fiatAccountLabel, isPendingButUsable } from "@/lib/services/depositAccounts";

export type FundingSource = {
  kind: "stablecoin" | "fiat";
  entityId: string;
  accountId: string;
  currency: string;
  network: string | null;
  label: string;
  available: string | null;
  isDefault: boolean;
};

type StableLike = {
  id?: string | null;
  entityId?: string | null;
  currency?: string | null;
  network?: string | null;
  status?: string | null;
  balance?: { available?: string | null; current?: string | null } | null;
};

type FiatLike = {
  id?: string | null;
  entity_id?: string | null;
  currency?: string | null;
  status?: string | null;
  display_name?: string | null;
  internal_account_number?: string | null;
  balance?: { available?: string | null; current?: string | null } | null;
};

const READY = new Set(["active", "ready", "open", "opened"]);
const ready = (status?: string | null) => READY.has((status || "").trim().toLowerCase());

function isStellarUsdc(s: { currency: string; network: string | null }) {
  return s.currency === "USDC" && (s.network || "").toLowerCase() === "stellar";
}

export function buildFundingSources(stablecoins: StableLike[], fiats: FiatLike[]): FundingSource[] {
  const out: FundingSource[] = [];
  for (const a of stablecoins) {
    if (!a.id || !a.entityId || !ready(a.status)) continue;
    const currency = (a.currency || "").toUpperCase();
    const network = a.network || null;
    out.push({
      kind: "stablecoin",
      entityId: a.entityId,
      accountId: a.id,
      currency,
      network,
      label: network ? `${currency} · ${network}` : currency,
      available: pickAvailableBalance(a.balance ?? null),
      isDefault: false,
    });
  }
  for (const a of fiats) {
    // A fiat account without bank details can still pay out from its balance.
    if (!a.id || !a.entity_id || !(ready(a.status) || isPendingButUsable(a))) continue;
    const currency = (a.currency || "").toUpperCase();
    out.push({
      kind: "fiat",
      entityId: a.entity_id,
      accountId: a.id,
      currency,
      network: null,
      // The customer's own name for it: a currency can hold several accounts.
      label: fiatAccountLabel(a),
      available: pickAvailableBalance(a.balance ?? null),
      isDefault: false,
    });
  }
  out.sort((x, y) => Number(isStellarUsdc(y)) - Number(isStellarUsdc(x)) || Number(x.kind === "fiat") - Number(y.kind === "fiat"));
  const def = defaultSource(out);
  return out.map((s) => ({ ...s, isDefault: s === def }));
}

export function defaultSource(sources: FundingSource[]): FundingSource | null {
  return sources.find(isStellarUsdc) ?? sources[0] ?? null;
}
