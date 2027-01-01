import { buildSendExplorerUrl } from "./accountSends";
import { isInboundStellarDeposit } from "./accountCredits";
import { isCardSpendTransaction } from "./cardTransactions";
import { customerSafeName, transactionPartyLabel } from "./channelLabels";
import { formatNetworkLabel } from "./entities";
import type { Transaction } from "./transactions";
import { describeTransactionStatus } from "./transactionStatus";
import { NO_FEE_TEXT, feeState } from "@/components/money/FeeDisclosure";

export type TransactionPresentation = Transaction & {
  client: string;
  type: string;
  amount: string;
  amountColor: string;
  ref: string;
  meta: string;
  dateLabel: string;
  statusLabel: string;
  statusIcon: string;
  statusColor: string;
  statusSoft: string;
  flagUrl: null;
  /**
   * Formatted fee for the row's own slot: a figure, "No fee", "Fee not
   * reported" for a terminal row we never got one for, or null while the
   * transaction is still moving and a figure may yet arrive.
   */
  feeLabel: string | null;
  /** Flattened for modal + PDF receipt. Recipient (out) / payer (in). */
  partyName: string | null;
  /**
   * Account-holder name when present and distinct from `partyName`
   * (send quote stores recipient as `payment.account_name`).
   */
  accountName: string | null;
  accountNumber: string | null;
  accountKind: string | null;
  networkName: string | null;
  methodType: string | null;
  railType: "mobile" | "bank" | null;
  /** Network-aware explorer URL (or null) when `tx_hash` can be linked. */
  explorerUrl: string | null;
  /** Human network label for detail rows (e.g. Stellar). */
  cryptoNetworkLabel: string | null;
  /** Enriched brand logo for card spend; null when unmatched or not a card row. */
  merchantLogoUrl: string | null;
  /** Enriched brand category for card spend (e.g. "Technology"). */
  merchantCategory: string | null;
  /** Issued card id for card spend (lets lists show that card's last four). */
  cardId: string | null;
  /**
   * What the recipient was paid when it differs from what left the account
   * (a KES payout funded from USDT): "411.88 KES". Null otherwise.
   */
  receiveLabel?: string | null;
};

/** Receiver/payer display name: party_name preferred, else account_name (quote destination). */
export function resolvePartyDisplayName(payment: Transaction["payment"]): {
  partyName: string | null;
  accountName: string | null;
} {
  const party = customerSafeName(payment?.party_name);
  const account = customerSafeName(payment?.account_name);
  if (party && account && party.toLowerCase() !== account.toLowerCase()) {
    return { partyName: party, accountName: account };
  }
  return {
    partyName: party || account,
    accountName: null,
  };
}

export function isCollectTransfer(transaction: { source?: string | null }): boolean {
  return (transaction.source || "").trim().toLowerCase() === "cctp_transfer";
}

export function isCollectSwap(transaction: { source?: string | null }): boolean {
  return (transaction.source || "").trim().toLowerCase() === "collect_swap";
}

/** Mobile money / bank deposit that the server converts into a EUR/USD/GBP account. */
export function isFiatAccountDeposit(transaction: { source?: string | null }): boolean {
  return (transaction.source || "").trim().toLowerCase() === "africa_fund_orchestration";
}

function amountText(amount?: string | null, currency?: string | null): string | null {
  const n = Number(String(amount ?? "").replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
  return `${formatted} ${String(currency || "").toUpperCase()}`.trim();
}

/** Where a fiat-account deposit is, in the customer's words. */
export function fiatDepositStagePhrase(transaction: Transaction): string {
  const stage = (transaction.stage || "").trim().toLowerCase();
  const dest = (transaction.destination_currency || transaction.currency || "").toUpperCase();
  const stable = (transaction.stable_currency || "stablecoin").toUpperCase();
  const paid = amountText(transaction.source_amount, transaction.source_currency);
  if (stage === "paying") return "Waiting for payment";
  if (stage === "converting") {
    const base = `Converting ${stable} to ${dest}`;
    return transaction.route === "bridged" ? `${base} · a few minutes` : base;
  }
  if (stage === "failed") {
    const reason = transaction.memo?.trim();
    return reason ? `Not converted · ${reason}` : "Not converted";
  }
  return paid ? `Paid ${paid}` : `Credited to ${dest}`;
}

/** Plain-language stage for a CCTP deposit that has not settled yet. */
export function collectStagePhrase(stage?: string | null, sourceChain?: string | null, destChain?: string | null): string {
  const value = (stage || "").trim().toLowerCase();
  const source = sourceChain?.trim() ? formatNetworkLabel(sourceChain) : "source chain";
  const dest = destChain?.trim() ? formatNetworkLabel(destChain) : "Stellar";

  // Corridor bridge lifecycle (post-settlement OnRamp → Collect).
  if (value === "fiat_received") return "Fiat received";
  if (value === "bridging") return `Bridging to ${dest}`;
  if (value === "credited") return "Credited";
  if (value === "skipped") return "Bridge skipped";
  // Collect worker stages.
  if (value === "attesting") return "bridging";
  if (value === "minting" || value.startsWith("mint")) return `crediting ${dest}`;
  if (value === "completed") return `from ${source}`;
  return `received on ${source}`;
}

function typeLabel(transaction: Transaction): string {
  if (isInboundStellarDeposit(transaction)) return "Stellar deposit";
  if (isCardSpendTransaction(transaction)) {
    if (transaction.status === "refunded" || transaction.direction === "in") {
      return "Card refund";
    }
    if (transaction.status === "declined") return "Card authorization";
    return "Card spend";
  }
  if ((transaction.source || "").trim().toLowerCase() === "currency_conversion") return "Convert";
  if (transaction.direction === "in") return "Deposit";
  if (transaction.direction === "out") return "Payout";
  return "Transaction";
}

function shortReference(value: string): string {
  if (value.length <= 18) return value;
  return `${value.slice(0, 10)}…${value.slice(-5)}`;
}

/**
 * The number the deposit confirmation showed ("#126"): a mobile money or bank
 * top-up into an account must read the same in Activity (M-21).
 */
function fundOrderReference(transaction: Transaction): string | null {
  if (!isFiatAccountDeposit(transaction)) return null;
  const id = Number(transaction.merchant_order_id);
  return Number.isInteger(id) && id > 0 ? `#${id}` : null;
}

/** Last four digits only: "•••• 5678". Short or empty values give null. */
function maskedPayerNumber(raw: string | null | undefined): string | null {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 7 ? `•••• ${digits.slice(-4)}` : null;
}

export function transactionReference(transaction: Transaction): string {
  const fundRef = fundOrderReference(transaction);
  if (fundRef) return fundRef;
  if (isInboundStellarDeposit(transaction)) {
    const hash = transaction.tx_hash?.trim();
    if (hash) return hash;
    const creditId = String(transaction.id || "").trim();
    if (creditId.startsWith("acr_")) return creditId;
  }
  return (
    transaction.external_order_id ||
    transaction.aggregator_order_id ||
    transaction.psp_transaction_id ||
    `EP-${transaction.id}`
  );
}

/**
 * Mboka and the aggregator often send naive ISO datetimes that are UTC.
 * `Date.parse` would treat those as the browser's zone and show the UTC clock.
 */
export function parseApiInstant(value: string): Date {
  const raw = value.trim().replace(" ", "T");
  if (!raw) return new Date(Number.NaN);
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
  const naiveDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw);
  return new Date(hasZone || !naiveDateTime ? raw : `${raw}Z`);
}

export function activityInstantMs(value: string | null | undefined): number {
  const time = parseApiInstant(String(value ?? "")).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function formatTransactionDate(value: string, now = new Date()): string {
  const date = parseApiInstant(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDelta = Math.round(
    (startToday.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000),
  );

  if (dayDelta === 0) return `Today, ${time}`;
  if (dayDelta === 1) return `Yesterday, ${time}`;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Card spend list: `Today · 09:14` / `Yesterday · 09:14` / `Sep 10 · 09:14`. */
export function formatCardSpendWhen(value: string, now = new Date()): string {
  const date = parseApiInstant(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDelta = Math.round(
    (startToday.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000),
  );

  if (dayDelta === 0) return `Today · ${time}`;
  if (dayDelta === 1) return `Yesterday · ${time}`;
  const day = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(date);
  return `${day} · ${time}`;
}

function railTypeFromPayment(transaction: Transaction): "mobile" | "bank" | null {
  const payment = transaction.payment;
  if (!payment) return null;
  const kind = (payment.account_kind || "").toLowerCase();
  const method = (payment.method_type || "").toLowerCase();
  if (kind === "phone" || method.includes("mobile") || method === "momo") return "mobile";
  if (kind === "bank_account" || method === "bank") return "bank";
  return null;
}

/** Customer-facing bank / M-Pesa confirmation when present on a fiat rail. */
export function fiatPaymentReference(transaction: Transaction): string | null {
  const rail = railTypeFromPayment(transaction);
  if (rail !== "bank" && rail !== "mobile") return null;
  const psp = transaction.psp_transaction_id?.trim() || "";
  if (!psp) return null;
  const lower = psp.toLowerCase();
  if (lower.startsWith("partner_send:")) return null;
  if (lower.startsWith("0x") && psp.length >= 42) return null;
  if (psp.length === 64 && /^[a-f0-9]+$/i.test(psp)) return null;
  return psp;
}

/**
 * Fee chip for a list row's meta line, or null to omit it.
 *
 * Only a real charge appears here. A list is scanned, not read, and tagging
 * every free row "No fee" would bury the rows that did cost something — the
 * detail view and the receipt state zero explicitly, so nothing is hidden by
 * leaving it out of the list. An unparseable or absent figure is also omitted
 * rather than guessed at.
 */
/**
 * Fee for a transaction row, resolved to one of three states.
 *
 * This used to return null for a zero fee, so a transfer that genuinely cost
 * nothing and one whose fee we never received looked identical — both blank.
 * A settled transaction that cost nothing should say so; one we have no
 * figure for must not imply it was free.
 *
 * Returns a bare figure ("1.50 KES") rather than "Fee 1.50 KES" — the row
 * labels the slot, and ActivityList prefixes it for screen readers.
 */
export function feeMetaLabel(transaction: Transaction): string | null {
  const raw = typeof transaction.fee_amount === "string" ? transaction.fee_amount.trim() : "";
  const state = feeState(raw);
  if (state === "none") return NO_FEE_TEXT;
  if ((transaction.fee_status || "").toLowerCase() === "not_charged") {
    const n = Number(raw.replace(/,/g, ""));
    const ccy =
      (typeof transaction.fee_currency === "string" && transaction.fee_currency.trim()) ||
      transaction.currency;
    if (Number.isFinite(n)) {
      return `${n.toFixed(2)} ${String(ccy || "").toUpperCase()} not charged`.trim();
    }
    return "Fee not charged";
  }
  if (state === "unknown") {
    // Still moving: the fee may yet arrive, so promising nothing beats
    // asserting "not reported" about a transaction that isn't finished.
    // Money received rarely carries a fee, and "Fee not reported" on every
    // deposit buried the payouts whose fee really is missing (M-01).
    const terminal = describeTransactionStatus(transaction.status).terminal;
    return terminal && transaction.direction !== "in" ? "Fee not reported" : null;
  }
  const n = Number(raw.replace(/,/g, ""));
  const ccy =
    (typeof transaction.fee_currency === "string" && transaction.fee_currency.trim()) ||
    transaction.currency;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
  return `${formatted} ${String(ccy || "").toUpperCase()}`.trim();
}

/**
 * Network to use for a tx-hash explorer link. A bare 64-hex hash (no `0x`)
 * is a Stellar transaction id — EVM hashes always carry `0x` — so it links
 * to the Stellar explorer even when the order's `crypto_network` names the
 * EVM chain the customer quoted on.
 */
export function explorerNetworkForHash(
  txHash: string | null | undefined,
  network: string | null | undefined,
): string | null | undefined {
  const hash = String(txHash ?? "").trim();
  if (/^[0-9a-f]{64}$/i.test(hash) && !String(network ?? "").toLowerCase().includes("stellar")) {
    return "stellar";
  }
  return network;
}

export function presentTransaction(transaction: Transaction): TransactionPresentation {
  const status = describeTransactionStatus(transaction.status);
  const kind = typeLabel(transaction);
  const currency = transaction.currency.toUpperCase();
  const sign = transaction.direction === "out" ? "−" : transaction.direction === "in" ? "+" : "";
  const numericAmount = Number(transaction.amount_fiat);
  const formattedAmount = Number.isFinite(numericAmount)
    ? new Intl.NumberFormat("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(numericAmount)
    : transaction.amount_fiat;
  const ref = transactionReference(transaction);
  const paymentRef = fiatPaymentReference(transaction);
  const dateLabel = formatTransactionDate(transaction.created_at);
  const payment = transaction.payment;
  const { partyName, accountName } = resolvePartyDisplayName(payment);
  // A payout funded from another currency (USDT → KES): the row's amount is
  // what left the account; the recipient's currency names the payout.
  const receiveCurrency = (transaction.destination_currency || "").toUpperCase();
  const paidAcross =
    transaction.direction === "out" &&
    Boolean(transaction.legs?.length) &&
    Boolean(receiveCurrency) &&
    receiveCurrency !== currency;
  const receiveLabel = paidAcross
    ? amountText(transaction.destination_amount, receiveCurrency)
    : null;
  const workflowLabel = transactionPartyLabel({
    direction: transaction.direction,
    currency: paidAcross ? receiveCurrency : transaction.currency,
    provider: transaction.provider,
  });
  const explorerUrl = buildSendExplorerUrl({
    txHash: transaction.tx_hash,
    network: explorerNetworkForHash(transaction.tx_hash, transaction.crypto_network),
  });
  const cryptoNetworkLabel = transaction.crypto_network
    ? formatNetworkLabel(transaction.crypto_network)
    : null;

  // List title: prefer recipient/payer name when Mboka sent payment details.
  // Fallback stays workflow · currency (never partner brands).
  const accountNumber = payment?.account_number?.trim() || null;
  const networkName = customerSafeName(payment?.network_name);
  const collect = isCollectTransfer(transaction);
  const swap = isCollectSwap(transaction);
  const swapSource = (transaction.source_currency || "EURC").trim().toUpperCase();
  const fiatDeposit = isFiatAccountDeposit(transaction);
  const fiatDepositDest = (transaction.destination_currency || currency).toUpperCase();
  // On-chain crypto sends rarely carry a recipient name (they're addressed
  // to a raw wallet) — without this, every one collapsed to the generic
  // "Payout · USDC", identical for a send to Base and a send to Arc.
  const cryptoSend = (transaction.source || "").trim().toLowerCase() === "stablecoin_send";
  // Collect EURC/USDT: exchange-style deposit copy — never "Convert" / "swap".
  const conversion = (transaction.source || "").trim().toLowerCase() === "currency_conversion";
  const client = conversion
    ? `Convert ${transaction.source_currency || transaction.currency} → ${transaction.destination_currency || ""}`.trim()
    : fiatDeposit
    ? `${networkName || (railTypeFromPayment(transaction) === "bank" ? "Bank" : "Mobile money")} → ${fiatDepositDest}`
    : collect
    ? "Deposit · USDC"
    : swap
      ? `Deposit · ${swapSource}`
      : partyName
        ? partyName
        : cryptoSend && cryptoNetworkLabel
          ? `${kind} to ${cryptoNetworkLabel} · ${currency}`
          : workflowLabel;
  // Fee moved out of `meta`: that line truncates, and a fee buried behind
  // an ellipsis is not disclosure. It renders under the amount instead.
  const feeLabel = feeMetaLabel(transaction);
  // Who paid: the payer's phone (masked), never the account holder's name (M-21).
  const payerNumber =
    fiatDeposit && payment?.account_kind === "phone" ? maskedPayerNumber(accountNumber) : null;
  const metaParts = fiatDeposit
    ? [fiatDepositStagePhrase(transaction), payerNumber ? `From ${payerNumber}` : null, dateLabel]
    : partyName && !collect
      ? [workflowLabel, networkName, accountNumber, receiveLabel ? `Gets ${receiveLabel}` : null, dateLabel]
      : [receiveLabel ? `Gets ${receiveLabel}` : null, dateLabel];
  if (collect) {
    // Collect rows carry their source chain in `crypto_network`; the credit lands on Stellar.
    const collectSource = transaction.source_chain || transaction.crypto_network;
    metaParts.unshift(
      transaction.status === "completed"
        ? `from ${collectSource?.trim() ? formatNetworkLabel(collectSource) : "Base"}`
        : collectStagePhrase(transaction.stage, collectSource),
    );
  }
  if (swap) {
    metaParts.unshift(
      transaction.status === "completed"
        ? "Credited"
        : "Awaiting on-chain confirmation",
    );
  }
  // Prefer the PSP confirmation code on fiat rails; else the order reference.
  metaParts.push(`Ref ${shortReference(fundOrderReference(transaction) || paymentRef || ref)}`);
  const meta = metaParts.filter(Boolean).join(" · ");

  // Collect Stellar deposits in flight read as Processing (not generic Pending).
  const fiatStage = (transaction.stage || "").trim().toLowerCase();
  const statusLabel =
    fiatDeposit && fiatStage === "converting"
      ? "Converting"
      : swap && transaction.status === "processing"
        ? "Processing"
        : status.label;

  return {
    ...transaction,
    client,
    type: kind,
    amount: `${sign}${formattedAmount} ${currency}`,
    amountColor: sign === "+" ? "var(--positive)" : "var(--ink)",
    ref,
    meta,
    feeLabel,
    dateLabel,
    statusLabel,
    statusIcon: status.icon,
    statusColor: status.color,
    statusSoft: status.soft,
    flagUrl: null,
    partyName,
    accountName,
    accountNumber,
    accountKind: payment?.account_kind?.trim() || null,
    networkName,
    methodType: payment?.method_type?.trim() || null,
    railType: railTypeFromPayment(transaction),
    explorerUrl,
    cryptoNetworkLabel,
    merchantLogoUrl: transaction.merchant?.logo_url?.trim() || null,
    merchantCategory: transaction.merchant?.category?.trim() || null,
    cardId: transaction.card_id ? String(transaction.card_id) : null,
    receiveLabel,
  };
}

export type TransactionLegLine = { key: string; label: string; status: string | null };

const LEG_STATUS_TEXT: Record<string, string> = {
  pending: "Pending",
  previewed: "Pending",
  confirming: "Sending",
  submitted: "In progress",
  processing: "In progress",
  completed: "Done",
  settled: "Done",
  failed: "Failed",
  expired: "Failed",
  refunded: "Refunded",
  canceled: "Canceled",
  cancelled: "Canceled",
};

/**
 * Plain-language steps for a payment Mboka folded into one row (receipt
 * "How it moved"). Customer copy: chain names, never partner names.
 */
export function describeTransactionLegs(
  legs: Transaction["legs"],
): TransactionLegLine[] {
  if (!legs?.length) return [];
  return legs.map((leg, index) => {
    const amount = amountText(leg.amount, leg.currency);
    const amountOut = amountText(leg.amount_out, leg.currency_out);
    const network = leg.network ? formatNetworkLabel(leg.network) : null;
    const kind = (leg.kind || "").toLowerCase();
    let label: string;
    if (kind === "stablecoin_send") {
      label = `Sent ${amount ?? leg.currency ?? "stablecoin"}${network ? ` on ${network}` : ""} to fund the payout`;
    } else if (kind === "conversion" || kind === "ledger_fx") {
      label = amount && leg.currency_out
        ? `Converted ${amount} to ${amountOut ?? leg.currency_out}`
        : "Converted between your accounts";
    } else if (kind === "book_transfer") {
      label = amount ? `Moved ${amount} between your accounts` : "Moved between your accounts";
    } else {
      label = amount ? `Paid out ${amountOut && leg.currency_out !== leg.currency ? amountOut : amount}` : "Paid out";
    }
    const status = (leg.status || "").toLowerCase();
    return {
      key: `${index}-${leg.id ?? kind}`,
      label,
      status: status ? LEG_STATUS_TEXT[status] ?? status : null,
    };
  });
}
