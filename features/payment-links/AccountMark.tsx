"use client";

import CoinMark, { isCoinMarkAsset } from "@/components/brand/CoinMark";
import { NetworkListIcon } from "@/components/brand/NetworkMark";
import { Flag } from "@/components/patterns/flow";
import type { LinkAccount } from "@/lib/services/paymentLinks";

/** Decorative logo for a payment-link account row: flag, or coin + chain. */
export default function AccountMark({ account }: { account: LinkAccount }) {
  const testId = `account-mark-${account.accountId}`;
  if (account.network) {
    return (
      <span aria-hidden data-testid={testId} className="relative flex size-7 shrink-0 items-center justify-center">
        <NetworkListIcon network={account.network} label={account.network} size={28} />
        {isCoinMarkAsset(account.currency) ? (
          <span className="absolute -bottom-0.5 -right-0.5 flex rounded-pill bg-card p-px">
            <CoinMark asset={account.currency} size={13} title={null} />
          </span>
        ) : null}
      </span>
    );
  }
  if (isCoinMarkAsset(account.currency)) {
    return (
      <span aria-hidden data-testid={testId} className="flex shrink-0">
        <CoinMark asset={account.currency} size={28} title={null} />
      </span>
    );
  }
  if (account.flagUrl) {
    return (
      <span aria-hidden data-testid={testId} className="flex shrink-0">
        <Flag url={account.flagUrl} className="size-7" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      data-testid={testId}
      className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-muted font-display text-overline-sm font-bold text-muted-foreground"
    >
      {account.currency.slice(0, 3)}
    </span>
  );
}
