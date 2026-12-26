import {
  isFundableStablecoinAccount,
  networksCompatible,
  toAssetNetwork,
  toPartnerNetwork,
  toUiNetworkKey,
  type FinancialAccount,
} from "@/lib/services/entities";
import { AFRICAN_FUND_FIAT_CURRENCIES } from "@/lib/services/fundOrchestration";

export type OnRampAsset = {
  currency: string;
  network: string;
};

export type OnRampDestination = {
  accountId: string | null;
  walletAddress: string;
  asset: OnRampAsset;
};

export type ResolveOnRampDestinationInput = {
  accounts: FinancialAccount[];
  /** Leftover UI chain key (`base` / `polygon` / `stellar`). */
  depositNetworkKey: string;
  /** UI asset key (`usdc` / `usdt`). Defaults to USDC. */
  depositAsset?: string | null;
  /** Account detail → Fund: pin this rail, never a leftover Polygon USDT. */
  selectedAccountId?: string | null;
  /** African path: fiat (EUR/USD/GBP) or the stablecoin being funded. */
  fundAfricanTargetCurrency?: string | null;
  /** Dashboard summary treasury — never used without a matching account asset. */
  summaryWallet?: string | null;
};

function clean(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function assetCurrency(depositAsset: string | null | undefined): string {
  const raw = (depositAsset || "usdc").trim().toUpperCase();
  return raw || "USDC";
}

function networksEqual(accountNetwork: string, networkKey: string): boolean {
  return networksCompatible(accountNetwork, networkKey);
}

function isStellarNetworkKey(networkKey: string): boolean {
  return toPartnerNetwork(networkKey) === "Stellar";
}

/**
 * Custodial deposit / receive network chips — mirrors Mboka creatable rails
 * (`networksForStablecoin` / SEND). Never list Ethereum or Solana here; those
 * were mock-only and cannot receive ElementPay custodial deposits.
 */
export const DEPOSIT_STABLECOIN_NETWORKS = [
  { key: "base", label: "Base" },
  { key: "polygon", label: "Polygon" },
  { key: "stellar", label: "Stellar" },
] as const;

export type DepositStablecoinNetworkKey =
  (typeof DEPOSIT_STABLECOIN_NETWORKS)[number]["key"];

/**
 * Network chips for Top-up / Receive by asset.
 * USDC: Base / Polygon / Stellar. USDT: Base / Polygon only here — Stellar USDT
 * is added by Collect rails in Top-up when the Aquarius trustline is open.
 * EURC: Stellar only (Aquarius → USDC).
 */
export function stablecoinNetworksForAsset<T extends { key: string }>(
  networks: readonly T[],
  asset: string | null | undefined,
): T[] {
  const currency = assetCurrency(asset);
  if (currency === "EURC") {
    return networks.filter((n) => isStellarNetworkKey(n.key));
  }
  if (currency === "USDT") {
    return networks.filter((n) => !isStellarNetworkKey(n.key));
  }
  return [...networks];
}

/**
 * Snap a leftover UI network key onto a chip that exists for this asset.
 * When `networks` is omitted, apply the catalog asset filter. When the caller
 * already built the chip list (Collect rails merge, etc.), trust that list.
 */
export function coerceStablecoinNetworkKey(
  networkKey: string | null | undefined,
  asset: string | null | undefined,
  networks?: readonly { key: string }[] | null,
): string {
  const options =
    networks != null && networks.length > 0
      ? [...networks]
      : stablecoinNetworksForAsset(DEPOSIT_STABLECOIN_NETWORKS, asset);
  const want = (networkKey || "").trim().toLowerCase();
  if (want && options.some((n) => n.key === want)) return want;
  return options[0]?.key ?? "base";
}

export type StablecoinPickerDestination = {
  address: string | null;
  emptyMessage: string;
  /**
   * When true, Receive / Top-up may offer Create Account for this rail
   * (Base / Polygon USDC|USDT, or Stellar USDC, with no listed account yet).
   * Stellar USDT/EURC are Collect rails on the USDC home — never Create Account.
   */
  offerCreate: boolean;
  /** Partner network code for pre-filling Create Account (`STELLAR`, …). */
  createNetwork?: string | null;
};

function isCreatableStablecoinNetwork(networkKey: string, currency: string): boolean {
  const partner = toPartnerNetwork(networkKey);
  if (!partner) return false;
  if (currency === "USDT") return partner === "Base" || partner === "Polygon";
  if (currency === "USDC") {
    return partner === "Base" || partner === "Polygon" || partner === "Stellar";
  }
  return false;
}

/**
 * Address shown on Receive / Top-up stablecoin pickers.
 * Stellar USDC uses a ready entity USDC wallet (G…) — never the EVM treasury.
 * Stellar USDT/EURC addresses come from Collect rails (DashboardApp); this
 * helper only returns the empty/trustline copy when those rails are absent.
 */
export function resolveStablecoinPickerDestination(input: {
  accounts: FinancialAccount[];
  asset: string | null | undefined;
  networkKey: string;
  treasuryWallet?: string | null;
}): StablecoinPickerDestination {
  const currency = assetCurrency(input.asset);
  const stellar = isStellarNetworkKey(input.networkKey);
  const accounts = input.accounts ?? [];
  const createNetwork = toPartnerNetwork(input.networkKey)?.toUpperCase() ?? null;
  const canCreate = isCreatableStablecoinNetwork(input.networkKey, currency);

  if (stellar && currency !== "USDC") {
    if (currency === "USDT" || currency === "EURC") {
      return {
        address: null,
        emptyMessage: `${currency} on Stellar credits after on-chain confirmation. The deposit address appears once your Collect trustline is ready.`,
        offerCreate: false,
      };
    }
    return {
      address: null,
      emptyMessage: `${currency} is not available on Stellar. Choose USDC or another network.`,
      offerCreate: false,
    };
  }

  const listedOnRail = accounts.find(
    (a) =>
      a.assetType.toLowerCase() === "stablecoin" &&
      a.currency.trim().toUpperCase() === currency &&
      networksEqual(a.network, input.networkKey),
  );
  const match = accounts.find(
    (a) =>
      isFundableStablecoinAccount(a) &&
      a.currency.trim().toUpperCase() === currency &&
      networksEqual(a.network, input.networkKey),
  );
  const matchedAddress = clean(match?.walletAddress);

  if (stellar) {
    if (matchedAddress) {
      return { address: matchedAddress, emptyMessage: "", offerCreate: false };
    }
    if (listedOnRail) {
      return {
        address: null,
        emptyMessage:
          "Your Stellar USDC account is still opening. Come back when it is active with a deposit address.",
        offerCreate: false,
      };
    }
    return {
      address: null,
      emptyMessage: "No Stellar USDC wallet yet. Create one to get a deposit address.",
      offerCreate: true,
      createNetwork,
    };
  }

  if (matchedAddress) {
    return { address: matchedAddress, emptyMessage: "", offerCreate: false };
  }

  const treasury = clean(input.treasuryWallet);
  // Summary treasury is the EVM deposit address — never treat a G… key as Base/Polygon.
  if (treasury && !treasury.startsWith("G")) {
    return { address: treasury, emptyMessage: "", offerCreate: false };
  }

  if (listedOnRail) {
    return {
      address: null,
      emptyMessage:
        "Your wallet on this network is still opening. Come back when it is active with a deposit address.",
      offerCreate: false,
    };
  }

  return {
    address: null,
    emptyMessage: canCreate
      ? `No ${currency} wallet on this network yet. Create one to get a deposit address.`
      : "Receive address unavailable. Open a ready wallet on this network or try again later.",
    offerCreate: canCreate,
    createNetwork: canCreate ? createNetwork : null,
  };
}

function destinationFrom(account: FinancialAccount): OnRampDestination | null {
  const walletAddress = clean(account.walletAddress);
  if (!walletAddress) return null;
  const network = toAssetNetwork(account.network);
  if (!network) return null;
  return {
    accountId: account.id,
    walletAddress,
    asset: {
      currency: account.currency.trim().toUpperCase(),
      network,
    },
  };
}

/**
 * Prefer the currently selected wallet when it already matches the rail;
 * otherwise the first ready wallet on that asset/network.
 */
export function pickFundableWalletForRail(opts: {
  accounts: FinancialAccount[];
  networkKey: string;
  currency: string | null | undefined;
  preferredAccountId?: string | null;
}): FinancialAccount | null {
  const wantCurrency = assetCurrency(opts.currency);
  const fundable = (opts.accounts ?? []).filter(
    (account) =>
      isFundableStablecoinAccount(account) &&
      account.currency.trim().toUpperCase() === wantCurrency &&
      networksEqual(account.network, opts.networkKey),
  );
  if (fundable.length === 0) return null;
  const preferredId = clean(opts.preferredAccountId);
  if (preferredId) {
    const preferred = fundable.find((account) => account.id === preferredId);
    if (preferred) return preferred;
  }
  return fundable[0] ?? null;
}

function isAfricanFiat(currency: string | null | undefined): boolean {
  const fiat = (currency || "").trim().toUpperCase();
  return (AFRICAN_FUND_FIAT_CURRENCIES as readonly string[]).includes(fiat);
}

/**
 * Pick wallet + asset for an OnRamp quote.
 *
 * The aggregator defaults omitted `asset` to USDT on Polygon — this helper
 * always returns both together, or null.
 */
export function resolveOnRampDestination(
  input: ResolveOnRampDestinationInput,
): OnRampDestination | null {
  const accounts = input.accounts ?? [];
  const selectedId = clean(input.selectedAccountId);

  if (selectedId) {
    const selected = accounts.find((a) => a.id === selectedId);
    if (selected && isFundableStablecoinAccount(selected)) {
      return destinationFrom(selected);
    }
    return null;
  }

  const wantCurrency = assetCurrency(input.depositAsset);
  const onNetwork = accounts.filter(
    (a) => isFundableStablecoinAccount(a) && networksEqual(a.network, input.depositNetworkKey),
  );
  const exact = onNetwork.find((a) => a.currency.trim().toUpperCase() === wantCurrency);
  if (exact) return destinationFrom(exact);

  // Stellar has no shared EVM treasury — do not fall through to Base/Polygon USDC.
  if (isStellarNetworkKey(input.depositNetworkKey)) {
    return null;
  }

  if (isAfricanFiat(input.fundAfricanTargetCurrency)) {
    const usdc =
      accounts.find(
        (a) =>
          isFundableStablecoinAccount(a) && a.currency.trim().toUpperCase() === "USDC",
      ) ?? null;
    if (usdc) return destinationFrom(usdc);
  }

  const anyWanted = accounts.find(
    (a) =>
      isFundableStablecoinAccount(a) && a.currency.trim().toUpperCase() === wantCurrency,
  );
  if (anyWanted) return destinationFrom(anyWanted);

  const summary = clean(input.summaryWallet);
  if (summary) {
    const matched = accounts.find(
      (a) => isFundableStablecoinAccount(a) && clean(a.walletAddress) === summary,
    );
    if (matched) return destinationFrom(matched);
  }

  return null;
}

export function describeMissingOnRampDestination(input: {
  selectedAccountId?: string | null;
  summaryFailed: boolean;
}): string {
  if (clean(input.selectedAccountId)) {
    return "This selected wallet is not ready to receive yet. Wait until it is active with a deposit address.";
  }
  if (input.summaryFailed) {
    return "We couldn't load your account details just now, so this payment can't be priced. Try again in a moment.";
  }
  return "No ready stablecoin deposit wallet matches this fund. Choose a ready wallet above, or open one under Accounts and wait until it is active.";
}

export type AfricanFundOpenIntent = {
  fundAfricanTargetCurrency: string;
  fundTargetAccountId: string | null;
  depositNetwork: string;
  depositAsset: string;
};

/**
 * State patch when opening African OnRamp from the account Fund chooser.
 * Stablecoin wallets pin that rail; fiat VAs land on Polygon USDT then
 * background-convert into the VA.
 */
export function resolveAfricanFundOpenIntent(input: {
  selectedKind: "fiat" | "stablecoin";
  selectedFiatCurrency?: string | null;
  selectedStablecoin?: { id: string; currency: string; network: string } | null;
  /** Preferred intermediate for fiat VA funding (Polygon USDT). */
  preferredStableAccount?: { id: string; currency: string; network: string } | null;
}): AfricanFundOpenIntent {
  if (input.selectedKind === "stablecoin" && input.selectedStablecoin) {
    const currency = input.selectedStablecoin.currency.trim().toUpperCase() || "USDC";
    return {
      fundAfricanTargetCurrency: currency,
      fundTargetAccountId: input.selectedStablecoin.id,
      depositNetwork: toUiNetworkKey(input.selectedStablecoin.network) || "base",
      depositAsset: currency.toLowerCase(),
    };
  }
  const fiat = (input.selectedFiatCurrency || "EUR").trim().toUpperCase() || "EUR";
  const preferred = input.preferredStableAccount;
  if (preferred?.id) {
    const currency = preferred.currency.trim().toUpperCase() || "USDT";
    return {
      fundAfricanTargetCurrency: fiat,
      fundTargetAccountId: preferred.id,
      depositNetwork: toUiNetworkKey(preferred.network) || "polygon",
      depositAsset: currency.toLowerCase(),
    };
  }
  return {
    fundAfricanTargetCurrency: fiat,
    fundTargetAccountId: null,
    depositNetwork: "polygon",
    depositAsset: "usdt",
  };
}

/**
 * Code on the Add money "You pay / You receive" toggle's receive side.
 *
 * Into a stablecoin wallet it is that wallet's coin. Into a USD account the
 * money lands as a dollar stablecoin and is converted 1:1 to USD, so the
 * toggle reads "USD" (the quote still sends `crypto_amount`). EUR/GBP accounts
 * keep the stablecoin code: their crypto amount is not an amount in EUR/GBP.
 */
export function depositReceiveCode(input: {
  /** Fiat account being funded (fundFiatAccountId set), else null. */
  fiatTargetCurrency?: string | null;
  stablecoinCurrency?: string | null;
  depositAsset?: string | null;
}): string {
  if ((input.fiatTargetCurrency || "").trim().toUpperCase() === "USD") return "USD";
  return (input.stablecoinCurrency || input.depositAsset || "USDC").trim().toUpperCase();
}
