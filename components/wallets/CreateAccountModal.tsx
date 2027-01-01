"use client";
import React, { useId, useState } from "react";
import {
  STABLECOIN_OPTIONS,
  NETWORK_OPTIONS,
  SUPPORTED_IBAN_CURRENCIES,
  currencyOptionsFor,
  isCurrencySupported,
  isStablecoinSupported,
  isStablecoinNetworkSupported,
  isFiatAccountNameTaken,
  networksForStablecoin,
  type SupportedAccountDescriptor,
} from "@/lib/services/depositAccounts";
import { isAllowlistedStellarStable } from "@/lib/config/stellarFeatures";
import { feeState } from "@/components/money/FeeDisclosure";
import { Button } from "@/components/ui/Button";
import {
  ACCOUNT_FEE_ACK_NOT_ALLOWED,
  ACCOUNT_FEE_ACK_NOT_ALLOWED_MESSAGE,
  ACCOUNT_FEE_ACK_REQUIRED,
  ACCOUNT_FEE_ACK_REQUIRED_MESSAGE,
  ACCOUNT_FEE_UNKNOWN_MESSAGE,
  ACCOUNT_FEES_PAST_DUE,
  ACCOUNT_FEES_PAST_DUE_MESSAGE,
  type AccountFeeConsent,
  type AccountFeeErrorCode,
} from "@/lib/services/accountFees";

export type CreateAccountModalProps = {
  createAccountName: string;
  setCreateAccountName: (e: React.ChangeEvent<HTMLInputElement>) => void;
  createAccountKind: string;
  createAccountCurrency: string;
  setCreateAccountCurrency: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  createAccountStablecoin: string;
  setCreateAccountStablecoin: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  createAccountNetwork: string;
  setCreateAccountNetwork: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  createAccountError: string;
  createAccountSaving: boolean;
  /**
   * Occupied (currency, network) slots as `USDC:BASE` / `USDT:POLYGON`.
   * Networks for the selected stablecoin are derived from this.
   */
  occupiedSlots?: readonly string[];
  /** ISO currencies already held (e.g. USD, EUR). */
  occupiedCurrencies?: readonly string[];
  /**
   * Open accounts per ISO currency. Defaults to one for each of
   * `occupiedCurrencies`.
   */
  currencyAccountCounts?: Readonly<Record<string, number>>;
  /**
   * Open accounts the banking provider issues per currency (from eligibility).
   * Defaults to 1; a currency is only unavailable once it reaches this.
   */
  maxAccountsPerCurrency?: number;
  /** Names of the open accounts per ISO currency, to keep new names distinct. */
  accountNamesByCurrency?: Readonly<Record<string, readonly string[]>>;
  /**
   * Live currency list from `supportedCurrenciesFromEligibility` — defaults
   * to the static USD/EUR constant when the backend hasn't shipped
   * `supported_accounts` yet, so this prop is optional.
   */
  supportedCurrencies?: readonly string[];
  /**
   * Full eligibility descriptors (same source as `supportedCurrencies`) —
   * used to look up a per-currency `monthly_maintenance_fee`. Absent on
   * today's backend, so the fee disclosure below simply never renders yet.
   * Covers stablecoin assets as well as fiat currencies: a structural
   * `isStablecoin ? null` here used to make it impossible for an on-chain
   * account to ever disclose a fee, whatever the backend published.
   */
  supportedAccounts?: readonly SupportedAccountDescriptor[];
  /**
   * `fee_schedule_version` from eligibility: the schedule the fee above was
   * read from. Sent back with the consent when the user ticks the fee box.
   */
  feeScheduleVersion?: string | null;
  /**
   * Code of the last open failure (`account_fees_past_due` 409 /
   * `account_fee_ack_required` 422), shown with its own copy. Ignored while
   * `createAccountError` is empty.
   */
  createAccountErrorCode?: AccountFeeErrorCode | null;
  /**
   * State of the live eligibility read the fee figure and `feeScheduleVersion`
   * come from. While a fee box is shown, submit waits for `ready`. Defaults
   * to `ready` (figures passed in are final).
   */
  feeInfoStatus?: "loading" | "ready" | "error";
  /** Re-read eligibility (Try again on an unknown fee). */
  onRefreshFeeInfo?: () => void;
  /** Opens the Account fees screen (past-due error link). */
  onViewAccountFees?: () => void;
  closeModal: () => void;
  /** `consent` is set only when the user ticked the monthly fee box. */
  submitCreateAccount: (consent: AccountFeeConsent | null) => void;
};

function slotKey(currency: string, network: string): string {
  return `${currency.trim().toUpperCase()}:${network.trim().toUpperCase()}`;
}

export default function CreateAccountModal(p: CreateAccountModalProps) {
  const isStablecoin = p.createAccountKind === "stablecoin";
  const feeCheckboxId = useId();
  // What the user agreed to when they ticked the box: currency, fee amount,
  // fee currency and schedule version. Consent counts only while all four
  // still match what is shown now (a refresh with identical values keeps it).
  const [ackedTerms, setAckedTerms] = useState<string | null>(null);
  // The asset this account would be billed on: the stablecoin for an
  // on-chain account, the ISO currency for a bank one. Looked up either way —
  // whether a fee exists is the backend's call, not the account kind's.
  const feeLookupCurrency = isStablecoin
    ? p.createAccountStablecoin
    : p.createAccountCurrency;
  const monthlyFee =
    (p.supportedAccounts ?? []).find(
      (d) => d.currency.trim().toUpperCase() === feeLookupCurrency.trim().toUpperCase(),
    )?.monthly_maintenance_fee ?? null;

  const errorCode = p.createAccountError ? (p.createAccountErrorCode ?? null) : null;
  const feeInfoStatus = p.feeInfoStatus ?? "ready";
  const feeKind = monthlyFee ? feeState(monthlyFee.amount) : "unknown";
  // Consent is only ever asked for a real figure: the box never shows for an
  // unknown fee, even when the server's 422 says one is needed.
  const requiresFeeAck = feeKind === "charged";
  // A published 0.00 needs nothing, whatever the live read is doing.
  const isFree = feeKind === "none";
  // The server counts an unknown fee as fee-bearing. Its 422 without a figure
  // here means: re-read eligibility (the shell does on that error) and block
  // until a figure arrives.
  const serverWantsAck = errorCode === ACCOUNT_FEE_ACK_REQUIRED;
  // Charged or not yet known: wait for the live read (the bootstrap figure has
  // no schedule version), and stop on a failed one.
  const feeLoading = !isFree && feeInfoStatus === "loading";
  const feeReadFailed = !isFree && feeInfoStatus === "error";
  const feeUnknown =
    feeReadFailed || (serverWantsAck && !requiresFeeAck && feeInfoStatus === "ready");
  const feeBlocked = feeLoading || feeUnknown;

  const currentFeeTerms = requiresFeeAck
    ? JSON.stringify([
        feeLookupCurrency.trim().toUpperCase(),
        String(monthlyFee?.amount ?? "").trim(),
        String(monthlyFee?.currency ?? "").trim().toUpperCase(),
        p.feeScheduleVersion ?? null,
      ])
    : null;
  const feeAcknowledged = currentFeeTerms !== null && ackedTerms === currentFeeTerms;

  const occupiedSlots = new Set(
    (p.occupiedSlots ?? []).map((s) => s.trim().toUpperCase()),
  );
  const occupiedCurrencies = new Set(
    (p.occupiedCurrencies ?? []).map((c) => c.trim().toUpperCase()),
  );
  const supportedCurrencies = p.supportedCurrencies ?? SUPPORTED_IBAN_CURRENCIES;
  const currencyOptions = currencyOptionsFor(supportedCurrencies);
  const maxPerCurrency =
    Number.isInteger(p.maxAccountsPerCurrency) && (p.maxAccountsPerCurrency as number) >= 1
      ? (p.maxAccountsPerCurrency as number)
      : 1;
  const openCount = (code: string): number => {
    const key = code.trim().toUpperCase();
    const counted = p.currencyAccountCounts?.[key];
    if (typeof counted === "number") return counted;
    return occupiedCurrencies.has(key) ? 1 : 0;
  };
  // "Full" is the provider's limit, not "already has one".
  const isCurrencyFull = (code: string): boolean => openCount(code) >= maxPerCurrency;

  const selectedCurrency = (p.createAccountStablecoin || "USDC").trim().toUpperCase();
  const networksForAsset = networksForStablecoin(selectedCurrency);
  const availableNetworks = networksForAsset.filter(
    (code) => !occupiedSlots.has(slotKey(selectedCurrency, code)),
  );
  const availableCurrencies = supportedCurrencies.filter((code) => !isCurrencyFull(code));

  const anyStablecoinSlotOpen = STABLECOIN_OPTIONS.some((o) => {
    if (!isStablecoinSupported(o.code)) return false;
    return networksForStablecoin(o.code).some(
      (net) => !occupiedSlots.has(slotKey(o.code, net)),
    );
  });

  const slotsFull = isStablecoin
    ? !anyStablecoinSlotOpen
    : availableCurrencies.length === 0;

  const selectedSlotTaken = isStablecoin
    ? Boolean(p.createAccountNetwork) &&
      Boolean(p.createAccountStablecoin) &&
      occupiedSlots.has(slotKey(p.createAccountStablecoin, p.createAccountNetwork))
    : Boolean(p.createAccountCurrency) && isCurrencyFull(p.createAccountCurrency);

  // Same-currency accounts are told apart by name, so a second one needs its own.
  const nameTaken =
    !isStablecoin &&
    Boolean(p.createAccountCurrency) &&
    isFiatAccountNameTaken(
      p.accountNamesByCurrency,
      p.createAccountCurrency,
      p.createAccountName,
    );

  const canSubmit =
    !p.createAccountSaving &&
    !slotsFull &&
    !selectedSlotTaken &&
    !nameTaken &&
    // Only a real charge needs consent. Gating on a published 0.00 would make
    // the user tick a box to agree to nothing.
    !feeBlocked &&
    (!requiresFeeAck || feeAcknowledged);

  // The panel says one thing: what this account costs. The rail explainer that
  // used to sit here was generic copy occupying the dialog's most prominent
  // slot, so it is gone. (The stablecoin wrong-network warning is *not* generic
  // — it moved to the network field's hint, next to the choice it warns about.)
  //
  // Three states, kept distinct for the same reason as `FeeDisclosure`:
  // a published figure, a published zero, and *no published figure at all*.
  // The schedule covers fewer currencies than this picker offers, so silence
  // here would read as "free" when it means "we have not been told".
  //
  // Only the amount is emphasised, not the whole sentence: bolding the lot
  // flattens it back into one grey block and the figure stops standing out.
  const feeHeadline = !feeLookupCurrency ? null : monthlyFee &&
    feeState(monthlyFee.amount) === "charged" ? (
    <>
      A monthly maintenance fee of{" "}
      <strong className="ep-wallets-create__kind-amount">
        {monthlyFee.currency} {monthlyFee.amount}
      </strong>{" "}
      will apply once you create this account.
    </>
  ) : monthlyFee ? (
    <>
      {/* Not --kind-amount: that is red because it marks a charge. "No fee"
          is the absence of one, so it emphasises without the alert colour. */}
      <strong className="ep-wallets-create__kind-free">No monthly fee</strong> on this{" "}
      {feeLookupCurrency} account.
    </>
  ) : (
    <>
      We&rsquo;ll confirm any applicable monthly account fees before they take effect. No
      published {feeLookupCurrency} monthly fee is currently available.
    </>
  );

  return (
    <div className="ep-wallets-create">
      {feeHeadline ? (
        <div className="ep-wallets-create__kind">
          <svg
            className="ep-wallets-create__kind-icon"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
            <circle cx="10" cy="10" r="2.25" />
            <path d="M5.5 8v4M14.5 8v4" />
          </svg>
          <p className="ep-wallets-create__kind-text">{feeHeadline}</p>
        </div>
      ) : null}

      {slotsFull ? (
        <div className="ep-wallets-create__error" role="status">
          {isStablecoin
            ? "You already have a stablecoin account on every available asset and network."
            : maxPerCurrency > 1
              ? `You already have ${maxPerCurrency} accounts in every supported currency (${supportedCurrencies.join(", ")}).`
              : `You already have fiat accounts for every supported currency (${supportedCurrencies.join(", ")}).`}
        </div>
      ) : null}

      <div className="ep-wallets-create__field">
        <label htmlFor="create-account-name" className="ep-wallets-create__label">
          Account name <span className="ep-wallets-create__req">*</span>
        </label>
        <input
          id="create-account-name"
          value={p.createAccountName}
          onChange={p.setCreateAccountName}
          placeholder="e.g. Payroll, Operations"
          autoComplete="off"
          className="ep-wallets-create__control"
          disabled={slotsFull || p.createAccountSaving}
          aria-invalid={nameTaken || undefined}
          aria-describedby={nameTaken ? "create-account-name-error" : undefined}
        />
        {nameTaken ? (
          <div id="create-account-name-error" className="ep-wallets-create__error" role="alert">
            You already have a {p.createAccountCurrency.trim().toUpperCase()} account called{" "}
            &ldquo;{p.createAccountName.trim()}&rdquo;. Choose a different name.
          </div>
        ) : null}
      </div>

      {isStablecoin ? (
        <>
          <div className="ep-wallets-create__field">
            <label htmlFor="create-account-stablecoin" className="ep-wallets-create__label">
              Stablecoin <span className="ep-wallets-create__req">*</span>
            </label>
            <select
              id="create-account-stablecoin"
              value={p.createAccountStablecoin}
              onChange={p.setCreateAccountStablecoin}
              disabled={slotsFull || p.createAccountSaving}
              className={
                p.createAccountStablecoin
                  ? "ep-wallets-create__control"
                  : "ep-wallets-create__control ep-wallets-create__control--placeholder"
              }
            >
              <option value="">Select stablecoin</option>
              {STABLECOIN_OPTIONS.map((o) => (
                <option
                  key={o.code}
                  value={o.code}
                  disabled={!isStablecoinSupported(o.code)}
                >
                  {o.label}
                  {isStablecoinSupported(o.code) ? "" : " — not available yet"}
                </option>
              ))}
            </select>
          </div>
          <div className="ep-wallets-create__field">
            <label htmlFor="create-account-network" className="ep-wallets-create__label">
              Network <span className="ep-wallets-create__req">*</span>
            </label>
            <select
              id="create-account-network"
              value={p.createAccountNetwork}
              onChange={p.setCreateAccountNetwork}
              disabled={slotsFull || p.createAccountSaving}
              className={
                p.createAccountNetwork
                  ? "ep-wallets-create__control"
                  : "ep-wallets-create__control ep-wallets-create__control--placeholder"
              }
            >
              <option value="">Select network</option>
              {NETWORK_OPTIONS.map((o) => {
                const supported =
                  isStablecoinNetworkSupported(o.code) &&
                  networksForAsset.includes(o.code);
                const taken =
                  Boolean(p.createAccountStablecoin) &&
                  occupiedSlots.has(slotKey(selectedCurrency, o.code));
                return (
                  <option
                    key={o.code}
                    value={o.code}
                    disabled={!supported || taken}
                  >
                    {o.label}
                    {!supported
                      ? p.createAccountStablecoin &&
                        isAllowlistedStellarStable(p.createAccountStablecoin) &&
                        o.code !== "STELLAR"
                        ? " — Stellar only"
                        : " — not available yet"
                      : taken
                        ? " — already open"
                        : ""}
                  </option>
                );
              })}
            </select>
            <div className="ep-wallets-create__hint">
              Choose the network carefully — funds sent on the wrong network cannot be
              recovered. One account per asset and network. USDC is available on Base,
              Polygon, and Stellar. Allowlisted Stellar rails like USDT or EURC settle as
              USDC after funding.
            </div>
          </div>
        </>
      ) : (
        <div className="ep-wallets-create__field">
          <label htmlFor="create-account-currency" className="ep-wallets-create__label">
            Currency <span className="ep-wallets-create__req">*</span>
          </label>
          <select
            id="create-account-currency"
            value={p.createAccountCurrency}
            onChange={p.setCreateAccountCurrency}
            disabled={slotsFull || p.createAccountSaving}
            className={
              p.createAccountCurrency
                ? "ep-wallets-create__control"
                : "ep-wallets-create__control ep-wallets-create__control--placeholder"
            }
          >
            <option value="">Select currency</option>
            {currencyOptions.map((c) => {
              const supported = isCurrencySupported(c.code, supportedCurrencies);
              const open = openCount(c.code);
              const taken = isCurrencyFull(c.code);
              return (
                <option
                  key={c.code}
                  value={c.code}
                  disabled={!supported || taken}
                >
                  {c.label} ({c.code})
                  {!supported
                    ? " — not available yet"
                    : taken
                      ? maxPerCurrency > 1
                        ? ` — limit of ${maxPerCurrency} reached`
                        : " — already open"
                      : open > 0
                        ? ` — ${open} open`
                        : ""}
                </option>
              );
            })}
          </select>
          <div className="ep-wallets-create__hint">
            {maxPerCurrency > 1
              ? `Available in ${supportedCurrencies.join(", ")}. You can open up to ${maxPerCurrency} accounts in the same currency; the name tells them apart.`
              : `Bank accounts are issued one per currency (${supportedCurrencies.join(", ")} only).`}
          </div>
        </div>
      )}

      {/* Outside the fiat/stablecoin branch on purpose: disclosed for whichever
          asset the backend published a fee for. The amount itself is stated in
          the panel above; this is only the consent step, so it does not repeat
          it as a hint line. Shown solely for a real, non-zero charge — there is
          nothing to consent to when the account is free or the fee is unknown. */}
      {requiresFeeAck ? (
        <div className="ep-wallets-create__field" style={{ marginTop: 10 }}>
          <label
            htmlFor={feeCheckboxId}
            style={{ display: "flex", alignItems: "flex-start", gap: 8 }}
          >
            <input
              id={feeCheckboxId}
              type="checkbox"
              checked={feeAcknowledged}
              onChange={(e) => setAckedTerms(e.target.checked ? currentFeeTerms : null)}
              // Only the live figure (with its schedule version) can be agreed to.
              disabled={p.createAccountSaving || feeInfoStatus !== "ready"}
            />
            <span className="ep-wallets-create__label" style={{ margin: 0 }}>
              I understand this account has a {monthlyFee?.amount} {monthlyFee?.currency}
              /month fee.
            </span>
          </label>
        </div>
      ) : null}

      {feeUnknown && !serverWantsAck ? (
        <div className="ep-wallets-create__error" role="alert">
          {ACCOUNT_FEE_UNKNOWN_MESSAGE}{" "}
          {p.onRefreshFeeInfo ? (
            <Button type="button" variant="link" onClick={p.onRefreshFeeInfo}>
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}

      {p.createAccountError ? (
        <div className="ep-wallets-create__error" role="alert">
          {errorCode === ACCOUNT_FEES_PAST_DUE ? (
            <>
              {ACCOUNT_FEES_PAST_DUE_MESSAGE}{" "}
              {p.onViewAccountFees ? (
                <Button type="button" variant="link" onClick={p.onViewAccountFees}>
                  View account fees
                </Button>
              ) : null}
            </>
          ) : errorCode === ACCOUNT_FEE_ACK_REQUIRED ? (
            // Loading / failed read first: a cached figure isn't something to tick.
            feeInfoStatus === "loading" ? (
              "Checking this account's fee…"
            ) : feeInfoStatus === "ready" && requiresFeeAck ? (
              ACCOUNT_FEE_ACK_REQUIRED_MESSAGE
            ) : (
              <>
                {ACCOUNT_FEE_UNKNOWN_MESSAGE}{" "}
                {p.onRefreshFeeInfo ? (
                  <Button type="button" variant="link" onClick={p.onRefreshFeeInfo}>
                    Try again
                  </Button>
                ) : null}
              </>
            )
          ) : errorCode === ACCOUNT_FEE_ACK_NOT_ALLOWED ? (
            ACCOUNT_FEE_ACK_NOT_ALLOWED_MESSAGE
          ) : (
            p.createAccountError
          )}
        </div>
      ) : null}

      <div className="ep-wallets-create__actions">
        <button
          type="button"
          onClick={p.closeModal}
          className="ep-wallets-create__btn ep-wallets-create__btn--ghost"
          disabled={p.createAccountSaving}
        >
          {slotsFull ? "Close" : "Cancel"}
        </button>
        <button
          type="button"
          onClick={() =>
            p.submitCreateAccount(
              requiresFeeAck && feeAcknowledged
                ? { feeAcknowledged: true, feeScheduleVersion: p.feeScheduleVersion ?? null }
                : null,
            )
          }
          disabled={!canSubmit}
          className="ep-wallets-create__btn ep-wallets-create__btn--primary"
        >
          {p.createAccountSaving ? "Creating…" : "Create account"}
        </button>
      </div>
    </div>
  );
}
