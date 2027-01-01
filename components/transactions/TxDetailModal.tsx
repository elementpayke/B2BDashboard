"use client";
import MbokaLogo from "@/components/brand/MbokaLogo";
import MbokaMark from "@/components/brand/MbokaMark";
import React, { useEffect, useId, useRef, useState } from "react";
import StatusBadge from "@/components/ui/StatusBadge";
import AssetMark from "@/components/money/AssetMark";
import { copyText } from "@/lib/clipboard";
import { NO_FEE_TEXT, feeState } from "@/components/money/FeeDisclosure";
import {
  buildReceiptPdfBlob,
  downloadPdfBlob,
  shareReceiptPdf,
} from "@/lib/documents/receiptPdf";
import {
  RECEIPT_SHARE_METHODS,
  buildReceiptSharePayload,
  canUseDeviceShare,
  emailShareUrl,
  smsShareUrl,
  telegramShareUrl,
  whatsappShareUrl,
  type ReceiptShareMethodId,
} from "@/lib/documents/receiptShare";
import { ChainIcon } from "@/components/transactions/ChainIcons";
import { formatNetworkLabel } from "@/lib/services/entities";
import {
  buildTransactionReceipt,
  receiptStatus,
  receiptAccountLabel,
  receiptFilename,
  receiptInstitutionLabel,
  receiptPartyLabel,
  receiptPaymentMethod,
  receiptPaymentRefLabel,
} from "@/lib/documents/transactionReceipt";
import { isTerminalOrderStatus } from "@/lib/services/orderStatus";
import { describeTransactionLegs } from "@/lib/services/transactionPresentation";
import type { OrderFailure } from "@/lib/services/orders";

export type TxDetailModalProps = {
  txDetail: any;
  /** True while the fetch-by-id (GET /v1/transactions/{id}) is in flight. */
  isLoading?: boolean;
  /** Non-null while the order hasn't reached a terminal status yet. */
  liveStatus?: { label: string; isFetching: boolean } | null;
  /** `failure` from GET /v1/orders/{id}; the transactions read does not carry it. */
  failure?: OrderFailure | null;
  /** Starts a new send. Offered when the failure says a retry can work. */
  onRetry?: () => void;
  onContactSupport?: () => void;
};

const FAILURE_STATUSES = new Set(["failed", "refunded", "canceled"]);
const GENERIC_FAILURE = "The payment could not be completed.";

/**
 * The "Tracking live" banner, or null. Only shown once a status read has
 * confirmed the order is still moving: while loading, after an error, or when
 * either the list row or the read is already final, there is nothing to track.
 */
export function txLiveStatusFor(opts: {
  detailStatus: string | null | undefined;
  polledStatus: string | null | undefined;
  isFetching: boolean;
}): { label: string; isFetching: boolean } | null {
  if (!opts.polledStatus) return null;
  const detail = (opts.detailStatus || "").toLowerCase();
  if (isTerminalOrderStatus(detail) || isTerminalOrderStatus(opts.polledStatus)) return null;
  return {
    label:
      opts.polledStatus === "frozen"
        ? "Frozen — needs review"
        : "Tracking live — updates automatically",
    isFetching: opts.isFetching,
  };
}

/** Row label for `updated_at`: on a final status it is when the order ended. */
function updatedLabel(status: string | null | undefined): string {
  switch ((status || "").toLowerCase()) {
    case "completed":
      return "Settled";
    case "failed":
      return "Failed";
    case "refunded":
      return "Refunded";
    case "canceled":
      return "Canceled";
    default:
      return "Last updated";
  }
}

function FailureNotice({
  failure,
  reference,
  onRetry,
  onContactSupport,
}: {
  failure: OrderFailure | null | undefined;
  reference: string;
  onRetry?: () => void;
  onContactSupport?: () => void;
}) {
  const fix = failure?.fix ?? "contact_support";
  const canRetry = Boolean(onRetry) && (fix === "retry" || fix === "edit_recipient");
  return (
    <div className="ep-txn-detail__failure" role="alert">
      <p className="ep-txn-detail__failure-title">Why this payment failed</p>
      <p className="ep-txn-detail__failure-message">{failure?.message || GENERIC_FAILURE}</p>
      {canRetry || onContactSupport ? (
        <div className="ep-txn-detail__failure-actions">
          {canRetry ? (
            <button type="button" className="ep-btn-primary" onClick={onRetry}>
              {fix === "edit_recipient" ? "Edit recipient and send again" : "Send again"}
            </button>
          ) : null}
          {onContactSupport ? (
            <button
              type="button"
              className="ep-btn-secondary"
              onClick={onContactSupport}
              aria-label={reference ? `Contact support about ${reference}` : "Contact support"}
            >
              Contact support
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

type StepState = "done" | "current" | "upcoming" | "failed";

type ProgressStep = {
  key: string;
  label: string;
  state: StepState;
};

function formatTimestamp(iso?: string | null): string | null {
  if (!iso) return null;
  const raw = iso.trim().replace(" ", "T");
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
  const d = new Date(hasZone ? raw : `${raw}Z`);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

function collectCurrentIndex(stage?: string | null, status?: string | null): number {
  const settled =
    (status || "").toLowerCase() === "completed" ||
    (stage || "").toLowerCase() === "completed" ||
    (stage || "").toLowerCase() === "credited";
  if (settled) return 3;
  const value = (stage || "").trim().toLowerCase();
  if (value === "minting" || value.startsWith("mint") || value === "bridging") return 2;
  if (value === "attesting" || value === "fiat_received") return 1;
  return 0;
}

function shortHash(hash: string): string {
  return hash.length > 20 ? `${hash.slice(0, 10)}…${hash.slice(-8)}` : hash;
}

/** Source chain → bridge → destination chain credit. Settled only after the credit is confirmed. */
function buildCollectProgressSteps(stage?: string | null, status?: string | null, sourceChain?: string | null, destChain?: string | null): ProgressStep[] {
  const value = (stage || "").trim().toLowerCase();
  const corridor = value === "fiat_received" || value === "bridging" || value === "credited";

  const source = sourceChain?.trim() ? formatNetworkLabel(sourceChain) : "source chain";
  const dest = destChain?.trim() ? formatNetworkLabel(destChain) : "Stellar";

  const labels = corridor
    ? ["Fiat received", `Bridging to ${dest}`, "Credited"]
    : [`Received on ${source}`, "Bridging", `Credited on ${dest}`];
  const current = collectCurrentIndex(stage, status);
  return labels.map((label, index) => ({
    key: label,
    label,
    state: current > index ? "done" : current === index ? "current" : "upcoming",
  }));
}

/** Stellar EURC/USDT Collect deposit — exchange-style, no swap language. */
function buildCollectSwapProgressSteps(status?: string | null): ProgressStep[] {
  const settled = (status || "").toLowerCase() === "completed";
  const current = settled ? 2 : 1;
  const labels = ["Received", "Confirming on-chain", "Credited"];
  return labels.map((label, index) => ({
    key: label,
    label,
    state: current > index ? "done" : current === index ? "current" : "upcoming",
  }));
}

/** Derive a readable status progression from the canonical transaction status. */
function buildProgressSteps(status?: string, source?: string | null, stage?: string | null, sourceChain?: string | null, destChain?: string | null): ProgressStep[] {
  if ((source || "").trim().toLowerCase() === "cctp_transfer") {
    return buildCollectProgressSteps(stage, status, sourceChain, destChain);
  }
  if ((source || "").trim().toLowerCase() === "collect_swap") {
    return buildCollectSwapProgressSteps(status);
  }
  const s = (status || "").toLowerCase();

  if (s === "failed") {
    return [
      { key: "created", label: "Created", state: "done" },
      { key: "processing", label: "Processing", state: "done" },
      { key: "failed", label: "Failed", state: "failed" },
    ];
  }
  if (s === "declined") {
    return [
      { key: "created", label: "Created", state: "done" },
      { key: "processing", label: "Authorization", state: "done" },
      { key: "declined", label: "Declined", state: "failed" },
    ];
  }
  if (s === "canceled") {
    return [
      { key: "created", label: "Created", state: "done" },
      { key: "canceled", label: "Canceled", state: "failed" },
    ];
  }
  if (s === "frozen") {
    return [
      { key: "created", label: "Created", state: "done" },
      { key: "processing", label: "Processing", state: "done" },
      { key: "frozen", label: "Frozen", state: "failed" },
    ];
  }
  if (s === "refunded") {
    return [
      { key: "created", label: "Created", state: "done" },
      { key: "settled", label: "Settled", state: "done" },
      { key: "refunded", label: "Refunded", state: "done" },
    ];
  }
  if (s === "completed") {
    return [
      { key: "created", label: "Created", state: "done" },
      { key: "processing", label: "Processing", state: "done" },
      { key: "settled", label: "Settled", state: "done" },
    ];
  }
  return [
    { key: "created", label: "Created", state: "done" },
    { key: "processing", label: "Processing", state: "current" },
    { key: "settled", label: "Settled", state: "upcoming" },
  ];
}

function DetailRow({
  label,
  value,
  mono = false,
  last = false,
  children,
}: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  last?: boolean;
  children?: React.ReactNode;
}) {
  const content = children ?? value;
  if (content == null || content === "") return null;
  return (
    <div className={`ep-txn-detail__row${last ? " ep-txn-detail__row--last" : ""}`}>
      <span className="ep-txn-detail__label">{label}</span>
      <span className={`ep-txn-detail__value${mono ? " ep-mono" : ""}`}>{content}</span>
    </div>
  );
}


function ActionIcon({ kind }: { kind: "share" | "download" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {kind === "share" ? (
        <>
          <path d="M12 15V3.5" />
          <path d="M7.5 8L12 3.5 16.5 8" />
          <path d="M5 12.5v6A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-6" />
        </>
      ) : (
        <>
          <path d="M12 3.5V15" />
          <path d="M7.5 10.5L12 15l4.5-4.5" />
          <path d="M4.5 20.5h15" />
        </>
      )}
    </svg>
  );
}

/** One reference, copied on its own, confirming "Copied" in place. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(false), 2000);
    return () => window.clearTimeout(timer);
  }, [done]);
  return (
    <button
      type="button"
      className="ep-txn-detail__copy"
      aria-label={`Copy ${label}`}
      onClick={() => {
        void copyText(value).then((ok) => {
          if (ok) setDone(true);
        });
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function ReceiptActions({ txDetail, settled }: { txDetail: any; settled: boolean }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const doc = buildTransactionReceipt(txDetail);
  const filename = receiptFilename(txDetail);
  const payload = buildReceiptSharePayload(doc, filename);

  async function runShare(id: ReceiptShareMethodId) {
    const pdf = buildReceiptPdfBlob(doc, filename);

    if (id === "pdf") {
      downloadPdfBlob(pdf.blob, pdf.filename);
      setToast("PDF saved");
      setOpen(false);
      return;
    }

    const result = await shareReceiptPdf(pdf);

    if (result === "failed") {
      setToast("Couldn’t share the PDF");
      return;
    }
    if (result === "aborted") {
      setOpen(false);
      return;
    }

    // Deep links can't attach files — after PDF share/download, open the
    // channel with a short caption so the user can attach the saved PDF.
    if (result === "downloaded") {
      if (id === "whatsapp") {
        window.open(whatsappShareUrl(payload.text), "_blank", "noopener,noreferrer");
        setToast("PDF saved — attach it in WhatsApp");
      } else if (id === "email") {
        window.location.href = emailShareUrl(payload.title, payload.text);
        setToast("PDF saved — attach it to your email");
      } else if (id === "sms") {
        window.location.href = smsShareUrl(payload.text);
        setToast("PDF saved — attach it in Messages if supported");
      } else if (id === "telegram") {
        window.open(telegramShareUrl(payload.text), "_blank", "noopener,noreferrer");
        setToast("PDF saved — attach it in Telegram");
      } else {
        setToast("PDF saved");
      }
    }

    setOpen(false);
  }

  const methods = RECEIPT_SHARE_METHODS.filter(
    (m) => m.id !== "device" || canUseDeviceShare(),
  );

  return (
    <div className="ep-txn-detail__actions" ref={rootRef}>
      {open ? (
        <button
          type="button"
          className="ep-txn-detail__share-backdrop"
          aria-label="Dismiss share menu"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <div className="ep-txn-detail__share-wrap">
        <button
          type="button"
          className="ep-btn-secondary ep-txn-detail__share"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label="Share receipt"
          onClick={() => setOpen((v) => !v)}
        >
          <ActionIcon kind="share" />
          <span>Share</span>
        </button>
        {open ? (
          <div className="ep-txn-detail__share-menu" id={menuId} role="menu">
            <div className="ep-txn-detail__share-sheet-label">Share receipt</div>
            {methods.map((m) => (
              <button
                key={m.id}
                type="button"
                role="menuitem"
                className="ep-txn-detail__share-item"
                onClick={() => void runShare(m.id)}
              >
                <span className="ep-txn-detail__share-label">{m.label}</span>
                <span className="ep-txn-detail__share-hint">{m.hint}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {/* A receipt is proof the money arrived, so it is offered only once the
          payment has settled. Before then the details above are what to share. */}
      {settled ? (
        <button
          type="button"
          className="ep-btn-primary ep-txn-detail__receipt"
          onClick={() => {
            const pdf = buildReceiptPdfBlob(doc, filename);
            downloadPdfBlob(pdf.blob, pdf.filename);
            setToast("PDF saved");
          }}
        >
          <ActionIcon kind="download" />
          <span>Download receipt</span>
        </button>
      ) : (
        <span className="ep-txn-detail__receipt-hint">Receipt available once settled.</span>
      )}
      {toast ? (
        <div className="ep-txn-detail__toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

export default function TxDetailModal({
  txDetail,
  isLoading,
  liveStatus,
  failure,
  onRetry,
  onContactSupport,
}: TxDetailModalProps) {
  // Hooks must run before the early return below.
  const [showSteps, setShowSteps] = useState(false);
  if (!txDetail) {
    return isLoading ? (
      <div className="ep-txn-detail__loading" role="status" aria-live="polite">
        <MbokaMark size={20} motion="inflight" title={null} />
        Loading transaction…
      </div>
    ) : null;
  }

  const created = formatTimestamp(txDetail.created_at);
  const updated = formatTimestamp(txDetail.updated_at);
  // Collect rows carry their source chain in `crypto_network`; the credit lands on Stellar.
  const steps = buildProgressSteps(
    txDetail.status,
    txDetail.source,
    txDetail.stage,
    txDetail.source_chain || txDetail.crypto_network,
  );
  const showUpdated = Boolean(updated && updated !== created);
  const collect = String(txDetail.source || "").trim().toLowerCase() === "cctp_transfer";
  const paymentMethod = collect
    ? "Cross-Chain Bridge"
    : receiptPaymentMethod(
        txDetail.provider,
        txDetail.railType,
        txDetail.networkName,
      );
  const txHash =
    typeof txDetail.tx_hash === "string" ? txDetail.tx_hash.trim() : "";
  const rawPaymentRef =
    typeof txDetail.psp_transaction_id === "string"
      ? txDetail.psp_transaction_id.trim()
      : "";
  // Some payouts carry the on-chain hash in psp_transaction_id. It is shown
  // once, as the linked Tx hash row, not as a "Mobile money reference".
  const paymentRef =
    rawPaymentRef && rawPaymentRef.toLowerCase() === txHash.toLowerCase()
      ? ""
      : rawPaymentRef;
  const partyName =
    typeof txDetail.partyName === "string" ? txDetail.partyName.trim() : "";
  const accountName =
    typeof txDetail.accountName === "string" ? txDetail.accountName.trim() : "";
  const accountNumber =
    typeof txDetail.accountNumber === "string" ? txDetail.accountNumber.trim() : "";

  // Two groups: the rows a business owner reads, and the references they
  // share as proof. References copy one at a time; detail rows do not.
  const references: { label: string; value: React.ReactNode; copy?: string }[] = [];
  if (typeof txDetail.ref === "string" && txDetail.ref.trim()) {
    references.push({ label: "Reference", value: txDetail.ref.trim(), copy: txDetail.ref.trim() });
  }
  const rows: { label: string; value: React.ReactNode; mono?: boolean }[] = [];
  if (created) rows.push({ label: "Date", value: created, mono: true });
  // A payout funded from another currency: the hero shows what left the
  // account, this row what the recipient was paid.
  const receiveLabel =
    typeof txDetail.receiveLabel === "string" ? txDetail.receiveLabel.trim() : "";
  if (receiveLabel) {
    rows.push({ label: "Recipient gets", value: receiveLabel, mono: true });
  }
  const legLines = describeTransactionLegs(Array.isArray(txDetail.legs) ? txDetail.legs : null);
  rows.push({ label: "Payment type", value: paymentMethod });
  if (accountName && accountName.toLowerCase() !== partyName.toLowerCase()) {
    rows.push({
      label: "Account name",
      value: accountName,
    });
  }
  const institution =
    typeof txDetail.networkName === "string" ? txDetail.networkName.trim() : "";
  const methodIsInstitution =
    Boolean(institution) &&
    institution.toLowerCase() === paymentMethod.toLowerCase();
  if (institution && !methodIsInstitution) {
    rows.push({
      label: receiptInstitutionLabel(
        txDetail.railType,
        txDetail.accountKind,
        institution,
        txDetail.provider,
      ),
      value: institution,
    });
  }
  if (accountNumber) {
    rows.push({
      label: receiptAccountLabel(
        txDetail.direction || "",
        txDetail.accountKind,
        txDetail.networkName,
        txDetail.provider,
        txDetail.railType,
      ),
      value: accountNumber,
      mono: true,
    });
  }
  if (paymentRef) {
    references.push({
      label: receiptPaymentRefLabel(
        txDetail.provider,
        txDetail.railType,
        txDetail.networkName,
      ),
      value: paymentRef,
      copy: paymentRef,
    });
  }

  // Fiat bank / mobile payouts should not surface crypto settlement rails.
  const isFiatRail =
    txDetail.railType === "bank" ||
    txDetail.railType === "mobile" ||
    txDetail.railType === "momo" ||
    (txDetail.accountKind || "").toLowerCase() === "bank_account" ||
    (txDetail.accountKind || "").toLowerCase() === "phone";

  const sourceTx =
    typeof txDetail.source_tx_hash === "string" ? txDetail.source_tx_hash.trim() : "";
  const burnTx =
    typeof txDetail.burn_tx_hash === "string" ? txDetail.burn_tx_hash.trim() : "";
  const mintTx =
    typeof txDetail.mint_tx_hash === "string" ? txDetail.mint_tx_hash.trim() : "";

  // Build explorer URLs for each chain
  const getExplorerUrl = (hash: string, chain: string): string | null => {
    if (!hash) return null;
    const chainLower = (chain || "").toLowerCase();
    const explorers: Record<string, (h: string) => string> = {
      base: (h) => `https://basescan.org/tx/${h}`,
      stellar: (h) => `https://stellar.expert/explorer/public/tx/${h}`,
      polygon: (h) => `https://polygonscan.com/tx/${h}`,
      ethereum: (h) => `https://etherscan.io/tx/${h}`,
      optimism: (h) => `https://optimistic.etherscan.io/tx/${h}`,
      arc: (h) => `https://basescan.io/tx/${h}`, // Arc uses Base explorer
      solana: (h) => `https://solscan.io/tx/${h}`,
    };
    return explorers[chainLower]?.(hash) || null;
  };

  const sourceChain = (txDetail.source_chain || txDetail.crypto_network || "").trim();
  const sourceExplorerUrl = getExplorerUrl(sourceTx, sourceChain);

  if (collect && sourceTx) {
    references.push({
      label: sourceChain ? `${formatNetworkLabel(sourceChain)} deposit` : "Source deposit",
      copy: sourceTx,
      value: sourceExplorerUrl ? (
        <a href={sourceExplorerUrl} target="_blank" rel="noopener noreferrer" className="ep-txn-detail__hash-link">
          <span className="ep-txn-detail__hash">{shortHash(sourceTx)}</span>
          <span className="ep-txn-detail__link-icon">↗</span>
        </a>
      ) : (
        sourceTx
      ),
    });
  }
  if (collect && burnTx) {
    const burnExplorerUrl = getExplorerUrl(burnTx, sourceChain);
    references.push({
      label: "Burn",
      copy: burnTx,
      value: burnExplorerUrl ? (
        <a href={burnExplorerUrl} target="_blank" rel="noopener noreferrer" className="ep-txn-detail__hash-link">
          <span className="ep-txn-detail__hash">{shortHash(burnTx)}</span>
          <span className="ep-txn-detail__link-icon">↗</span>
        </a>
      ) : (
        burnTx
      ),
    });
  }
  if (collect && mintTx) {
    const mintExplorerUrl = getExplorerUrl(mintTx, "stellar");
    references.push({
      label: "Stellar mint",
      copy: mintTx,
      value: mintExplorerUrl ? (
        <a href={mintExplorerUrl} target="_blank" rel="noopener noreferrer" className="ep-txn-detail__hash-link">
          <span className="ep-txn-detail__hash">{shortHash(mintTx)}</span>
          <span className="ep-txn-detail__link-icon">↗</span>
        </a>
      ) : (
        mintTx
      ),
    });
  }
  const feeAmount =
    typeof txDetail.fee_amount === "string" ? txDetail.fee_amount.trim() : "";
  const feeCurrency =
    typeof txDetail.fee_currency === "string" && txDetail.fee_currency.trim()
      ? txDetail.fee_currency.trim()
      : "";
  const feeStatus =
    typeof txDetail.fee_status === "string" ? txDetail.fee_status.trim() : "";
  // The fee row is unconditional. It used to render only for a non-zero
  // amount, so a free transfer and one whose fee we simply never received
  // looked identical — both blank. A settled transaction that cost nothing
  // should say so.
  {
    const feeLabel = collect ? "Circle fee" : "Fee";
    const feeBase = feeCurrency ? `${feeAmount} ${feeCurrency}` : feeAmount;
    const feeValue =
      feeState(feeAmount) === "none"
        ? NO_FEE_TEXT
        : feeAmount
          ? feeStatus && feeStatus.toLowerCase() !== "final"
            ? `${feeBase} · ${feeStatus.replace(/_/g, " ")}`
            : feeBase
          : // Settled and still no figure: there is no later moment to point
            // the reader at, so say what we know rather than promise one.
            "Not reported";
    rows.push({ label: feeLabel, value: feeValue });
  }

  const explorerUrl =
    typeof txDetail.explorerUrl === "string" ? txDetail.explorerUrl.trim() : "";
  // Bank / mobile payouts still have an on-chain crypto leg; link it too.
  if (txHash && !collect) {
    references.push({
      label: "Tx hash",
      copy: txHash,
      value: explorerUrl ? (
        <>
          <span className="ep-txn-detail__hash">{txHash}</span>{" "}
          <a href={explorerUrl} target="_blank" rel="noopener noreferrer">
            View on chain
          </a>
        </>
      ) : (
        txHash
      ),
    });
  }

  const sourceChainStr =
    typeof txDetail.source_chain === "string" ? txDetail.source_chain.trim() : "";
  if (sourceChainStr && collect) {
    rows.push({
      label: "Source chain",
      value: (
        <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <ChainIcon chain={sourceChainStr} size={18} />
          {formatNetworkLabel(sourceChainStr)}
        </span>
      ),
    });
  }

  const cryptoNetworkLabel =
    (typeof txDetail.cryptoNetworkLabel === "string" &&
      txDetail.cryptoNetworkLabel.trim()) ||
    (typeof txDetail.crypto_network === "string" && txDetail.crypto_network.trim()
      ? txDetail.crypto_network.trim()
      : "");
  if (cryptoNetworkLabel && (!isFiatRail || Boolean(txHash))) {
    // Prefer human label when present (e.g. "Stellar" over stellar_testnet).
    const networkDisplay =
      typeof txDetail.cryptoNetworkLabel === "string" && txDetail.cryptoNetworkLabel.trim()
        ? txDetail.cryptoNetworkLabel.trim()
        : cryptoNetworkLabel;
    rows.push({ label: collect ? "Destination chain" : "Network", value: networkDisplay });
  }

  const fromAddress =
    typeof txDetail.from_address === "string" ? txDetail.from_address.trim() : "";
  if (fromAddress && !isFiatRail) {
    rows.push({ label: "From", value: fromAddress, mono: true });
  }

  const toAddress =
    typeof txDetail.to_address === "string" ? txDetail.to_address.trim() : "";
  if (toAddress && !isFiatRail) {
    rows.push({ label: "To", value: toAddress, mono: true });
  }

  const memo = typeof txDetail.memo === "string" ? txDetail.memo.trim() : "";
  if (memo) {
    rows.push({ label: "Narration", value: memo, mono: true });
  }

  if (showUpdated && updated) {
    rows.push({ label: updatedLabel(txDetail.status), value: updated, mono: true });
  }

  const status = receiptStatus(txDetail.status);
  const failed = FAILURE_STATUSES.has(String(txDetail.status || "").toLowerCase());
  const reference = typeof txDetail.ref === "string" ? txDetail.ref : "";

  const settled = String(txDetail.status || "").toLowerCase() === "completed";
  // One plain sentence instead of a row of dots. The steps stay, one tap away.
  const outcome = settled
    ? txDetail.direction === "in"
      ? "The money is in your account."
      : partyName
        ? `The money has reached ${partyName}.`
        : "The money has reached its destination."
    : liveStatus?.label || "This payment is on its way.";
  const directionLabel =
    txDetail.direction === "in" ? "Inflow" : txDetail.direction === "out" ? "Outflow" : null;
  // The counterparty leads, with the account's own mark beside it. On a fiat
  // rail the account number already has its own labelled row, so the card
  // carries only the address at the counterparty's end of the transfer — the
  // one they sent from on money in, the one we paid on money out — which
  // otherwise has no row of its own.
  const partySub = !partyName
    ? ""
    : isFiatRail
      ? ""
      : (txDetail.direction === "in" ? fromAddress : toAddress) || accountNumber;
  // The From/To row holding that same address would now say it twice.
  const shownRows = partySub
    ? rows.filter((row) => !(typeof row.value === "string" && row.value === partySub))
    : rows;

  return (
    <div className="ep-txn-detail">
      <header className={`ep-txn-detail__hero ep-txn-detail__hero--${status.tone}`}>
        <div className="ep-txn-detail__brand">
          <MbokaLogo size={22} sub="Business" />
          <span className="ep-txn-detail__brand-kind">
            Payment receipt
          </span>
        </div>
        <div
          className={`ep-txn-detail__amount ep-mono${txDetail.direction === "in" ? " ep-txn-detail__amount--in" : ""}`}
          style={{ color: txDetail.amountColor || "var(--ink)" }}
        >
          {txDetail.amount}
        </div>
        <div className="ep-txn-detail__status">
          <StatusBadge
            label={txDetail.statusLabel}
            icon={txDetail.statusIcon}
            color={txDetail.statusColor}
            soft={txDetail.statusSoft}
            size="md"
          />
          {directionLabel ? (
            <span className="ep-txn-detail__direction">{directionLabel}</span>
          ) : null}
        </div>
      </header>

      {failed ? (
        <FailureNotice
          failure={failure}
          reference={reference}
          onRetry={onRetry}
          onContactSupport={onContactSupport}
        />
      ) : (
        <div className="ep-txn-detail__outcome">
          <p className="ep-txn-detail__outcome-text">{outcome}</p>
          {steps.length > 0 ? (
            <button
              type="button"
              className="ep-txn-detail__steps-toggle"
              aria-expanded={showSteps}
              onClick={() => setShowSteps((open) => !open)}
            >
              {showSteps ? "Hide steps" : "Show steps"}
            </button>
          ) : null}
        </div>
      )}

      {liveStatus ? (
        <div
          className={`ep-txn-detail__live${liveStatus.isFetching ? " ep-txn-detail__live--fetching" : ""}`}
          role="status"
          aria-live="polite"
        >
          <span className="ep-txn-detail__live-dot" aria-hidden />
          <span>{liveStatus.label}</span>
        </div>
      ) : null}

      {showSteps || failed ? (
      <ol className="ep-txn-detail__progress" aria-label="Status progression">
        {steps.map((step, index) => {
          // Determine which chain icon to show for CCTP transfers
          let chainForIcon = "";
          if (collect) {
            if (index === 0) {
              chainForIcon = sourceChain; // First step: source chain
            } else if (index === steps.length - 1) {
              chainForIcon = "stellar"; // Last step: destination (usually Stellar)
            }
          }

          return (
            <li
              key={step.key}
              className={`ep-txn-detail__step ep-txn-detail__step--${step.state}`}
              aria-current={step.state === "current" ? "step" : undefined}
            >
              {index > 0 ? <span className="ep-txn-detail__step-line" aria-hidden /> : null}
              <span className="ep-txn-detail__step-dot" aria-hidden />
              <span className="ep-txn-detail__step-label">
                {chainForIcon && <ChainIcon chain={chainForIcon} size={18} />}
                {step.label}
                <span className="ep-txn-detail__sr">
                  {step.state === "done"
                    ? " — complete"
                    : step.state === "current"
                      ? " — current"
                      : step.state === "failed"
                        ? " — issue"
                        : " — upcoming"}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      ) : null}

      {partyName ? (
        <div className="ep-txn-detail__party-card">
          <AssetMark
            code={(txDetail.receiveLabel && txDetail.destination_currency) || txDetail.currency || ""}
            flagUrl={txDetail.flagUrl}
            network={txDetail.crypto_network}
            className="ep-txn-detail__party-mark"
            coinSize={36}
          />
          <span className="ep-txn-detail__party-text">
            <span className="ep-txn-detail__party-name">
              <span className="ep-txn-detail__sr">
                {receiptPartyLabel(txDetail.direction || "")}:{" "}
              </span>
              {partyName}
            </span>
            {partySub ? (
              <span className="ep-txn-detail__party-sub ep-mono">{partySub}</span>
            ) : null}
          </span>
        </div>
      ) : null}

      <div className="ep-txn-detail__rows">
        {shownRows.map((row, i) => (
          <DetailRow
            key={row.label}
            label={row.label}
            mono={row.mono}
            last={i === shownRows.length - 1}
          >
            {row.value}
          </DetailRow>
        ))}
      </div>
      {legLines.length > 1 ? (
        <section className="ep-txn-detail__refs" aria-labelledby="ep-txn-legs-title">
          <h3 id="ep-txn-legs-title" className="ep-txn-detail__refs-title">
            How it moved
          </h3>
          <ol className="ep-txn-detail__refs-list">
            {legLines.map((leg) => (
              <li className="ep-txn-detail__ref" key={leg.key}>
                <span className="ep-txn-detail__ref-text">
                  <span className="ep-txn-detail__ref-value">{leg.label}</span>
                  {leg.status ? (
                    <span className="ep-txn-detail__ref-label">{leg.status}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {references.length > 0 ? (
        <section className="ep-txn-detail__refs" aria-labelledby="ep-txn-refs-title">
          <h3 id="ep-txn-refs-title" className="ep-txn-detail__refs-title">
            References
          </h3>
          <div className="ep-txn-detail__refs-list">
            {references.map((item) => (
              <div className="ep-txn-detail__ref" key={item.label}>
                <span className="ep-txn-detail__ref-text">
                  <span className="ep-txn-detail__ref-label">{item.label}</span>
                  <span className="ep-txn-detail__ref-value ep-mono">{item.value}</span>
                </span>
                {item.copy ? <CopyButton value={item.copy} label={item.label} /> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {!txDetail.hideReceipt && !failed ? (
        <ReceiptActions txDetail={txDetail} settled={settled} />
      ) : null}
    </div>
  );
}
