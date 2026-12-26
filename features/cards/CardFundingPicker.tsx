"use client";
import * as React from "react";
import CoinMark, { isCoinMarkAsset } from "@/components/brand/CoinMark";
import { Flag, Initials } from "@/components/patterns/flow";
import { Amount } from "@/components/ui/Amount";
import ChoicePicker, { type ChoicePickerOption } from "@/components/ui/ChoicePicker";

/** One account the business owns, as the Cards "Funded from" picker shows it. */
export type CardFundingAccount = {
  id: string;
  /** Account name as shown elsewhere in the dashboard, e.g. "usd Bank Account (USD)". */
  label: string;
  currency: string;
  /** Raw available balance; null when the partner returned none. */
  balanceAmount: number | null;
  /** Flag for single-country fiat; null for stablecoins. */
  flagUrl?: string | null;
  /** Settlement chain for stablecoins. */
  network?: string | null;
};

export type CardFundingOption = ChoicePickerOption & { eligible: boolean };

const STABLECOINS = new Set(["USDC", "USDT", "EURC", "PYUSD"]);

/**
 * Why an account can't fund a card, or null when it can. Cards only spend
 * from an active fiat USD account (Mboka `_gate_local_usd`), so every other
 * account is listed but greyed out with the way to use it.
 */
export function cardFundingReason(account: CardFundingAccount, eligible: boolean): string | null {
  if (eligible) return null;
  const currency = account.currency.toUpperCase();
  if (STABLECOINS.has(currency)) return `Stablecoin · convert ${currency} to USD to spend it on cards`;
  if (currency === "USD") return "This USD account isn't active yet";
  return `Cards spend USD · convert ${currency} to USD first`;
}

function AccountMark({ account }: { account: CardFundingAccount }) {
  if (account.flagUrl) return <Flag url={account.flagUrl} className="size-7" />;
  const coin = account.currency.toUpperCase();
  if (isCoinMarkAsset(coin)) {
    return (
      <span aria-hidden className="flex shrink-0">
        <CoinMark asset={coin} size={28} title={null} />
      </span>
    );
  }
  return <Initials name={account.label} small />;
}

/** Usable accounts first (in the order given), then the rest with a reason. */
export function buildCardFundingOptions(
  accounts: CardFundingAccount[],
  eligibleIds: ReadonlySet<string>,
): CardFundingOption[] {
  const options = accounts.map((account): CardFundingOption => {
    const eligible = eligibleIds.has(account.id);
    const reason = cardFundingReason(account, eligible);
    return {
      value: account.id,
      label: account.label,
      leading: <AccountMark account={account} />,
      trailing: <Amount value={account.balanceAmount} currency={account.currency} size="sm" />,
      description: reason ?? undefined,
      disabled: !eligible,
      keywords: [account.currency, account.network, account.balanceAmount ?? ""].join(" "),
      eligible,
    };
  });
  return [...options.filter((o) => o.eligible), ...options.filter((o) => !o.eligible)];
}

export type CardFundingPickerProps = {
  accounts: CardFundingAccount[];
  eligibleIds: ReadonlySet<string>;
  value: string;
  onChange: (accountId: string) => void;
  disabled?: boolean;
};

/** Searchable "Funded from" picker: flag, account name and balance per row. */
export default function CardFundingPicker({
  accounts,
  eligibleIds,
  value,
  onChange,
  disabled,
}: CardFundingPickerProps) {
  const options = React.useMemo(
    () => buildCardFundingOptions(accounts, eligibleIds),
    [accounts, eligibleIds],
  );
  const usable = options.filter((o) => o.eligible).length;
  return (
    <ChoicePicker
      id="new-card-funding"
      label="Funded from"
      title="Fund this card from"
      placeholder={usable ? "Search accounts" : "No active USD account"}
      labelStyle="form"
      searchable={options.length > 4}
      compactSheet={options.length <= 8}
      value={value}
      options={options}
      onChange={onChange}
      disabled={disabled || usable === 0}
      hint="Cards spend from a USD account. Other currencies show here so you can see what to convert."
    />
  );
}
