"use client";

/**
 * Logos for the send-to-many screens, from artwork the app already ships:
 * coin + chain for stablecoin accounts, a flag for fiat accounts, and the
 * operator mark for mobile money. Decorative: the name is always beside it.
 */
import CoinMark, { isCoinMarkAsset } from "@/components/brand/CoinMark";
import { NetworkListIcon } from "@/components/brand/NetworkMark";
import { Flag } from "@/components/patterns/flow";
import { resolveMobileMoneyBrand } from "@/lib/services/mobileMoneyBrands";
import { cn } from "@/lib/utils";
import type { FundingSource } from "./sources";

/** Shared currencies (XOF/XAF) and coins have no single flag. */
const NO_FLAG = new Set(["XOF", "XAF", "USDC", "USDT", "EURC"]);

export function currencyFlagUrl(currency: string): string | null {
  const code = (currency || "").trim().toUpperCase();
  if (code.length !== 3 || NO_FLAG.has(code)) return null;
  return `https://flagcdn.com/w40/${code.slice(0, 2).toLowerCase()}.png`;
}

export function SourceMark({ source, size = 36 }: { source: Pick<FundingSource, "currency" | "network">; size?: 28 | 36 }) {
  const box = size === 28 ? "size-7" : "size-9";
  const coin = source.currency.toUpperCase();
  if (source.network) {
    return (
      <span aria-hidden className={cn("relative flex shrink-0 items-center justify-center", box)}>
        <NetworkListIcon network={source.network} label={source.network} size={size} />
        {isCoinMarkAsset(coin) ? (
          <span className="absolute -bottom-0.5 -right-0.5 flex rounded-pill bg-card p-px">
            <CoinMark asset={coin} size={size === 28 ? 13 : 16} title={null} />
          </span>
        ) : null}
      </span>
    );
  }
  if (isCoinMarkAsset(coin)) {
    return (
      <span aria-hidden className="flex shrink-0">
        <CoinMark asset={coin} size={size} title={null} />
      </span>
    );
  }
  const flag = currencyFlagUrl(coin);
  return flag ? <Flag url={flag} className={box} /> : <CurrencyBadge code={coin} className={box} />;
}

/** Flag for a currency people receive, or a code badge. */
export function CurrencyMark({ currency, className = "size-5" }: { currency: string; className?: string }) {
  const code = (currency || "").toUpperCase();
  if (isCoinMarkAsset(code)) {
    return (
      <span aria-hidden className="flex shrink-0">
        <CoinMark asset={code} size={20} title={null} />
      </span>
    );
  }
  const flag = currencyFlagUrl(code);
  return flag ? <Flag url={flag} className={className} /> : <CurrencyBadge code={code} className={className} />;
}

function CurrencyBadge({ code, className }: { code: string; className?: string }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-pill bg-muted font-display text-overline-sm font-bold text-muted-foreground", className)}>
      {code.slice(0, 3)}
    </span>
  );
}

/** Mobile money operator logo; null when the network isn't a known brand. */
export function OperatorMark({ network, className = "size-5" }: { network: string | null | undefined; className?: string }) {
  const brand = resolveMobileMoneyBrand(network);
  if (!brand || brand.key === "generic") return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static brand svg from /public
    <img src={brand.logoSrc} alt="" aria-hidden className={cn("shrink-0 rounded-xs object-contain", className)} />
  );
}
