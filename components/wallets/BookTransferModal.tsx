"use client";

import React, { useMemo, useState } from "react";
import FeeDisclosureRows, { feeDisclosureText } from "@/components/money/FeeDisclosure";
import {
  bookTransferTotalDebit,
  bookTransfersApi,
  type BookTransferPreview,
} from "@/lib/services/bookTransfers";
import { formatConvertAmount } from "@/lib/services/conversions";
import { depositAccountsApi, type TransferRecipient } from "@/lib/services/depositAccounts";
import type { FinancialAccount } from "@/lib/services/entities";
import { ApiRequestError } from "@/lib/apiClient";

export type BookTransferModalProps = {
  entityId: string;
  source: FinancialAccount;
  candidates: FinancialAccount[];
  onDone: () => void;
  onCancel: () => void;
};

export default function BookTransferModal({
  entityId,
  source,
  candidates,
  onDone,
  onCancel,
}: BookTransferModalProps) {
  const sameCurrency = useMemo(
    () =>
      candidates.filter(
        (a) =>
          a.id !== source.id &&
          (a.currency || "").toUpperCase() === (source.currency || "").toUpperCase() &&
          (a.assetType || "").toLowerCase() === "fiat",
      ),
    [candidates, source],
  );
  // Where the money goes: one of the business's own accounts, or another
  // Mboka account found by its Mboka number.
  const [destKind, setDestKind] = useState<"own" | "mboka">(
    sameCurrency.length > 0 ? "own" : "mboka",
  );
  const [ownDestId, setOwnDestId] = useState(sameCurrency[0]?.id || "");
  const [mbokaNumber, setMbokaNumber] = useState("");
  const [recipient, setRecipient] = useState<TransferRecipient | null>(null);
  const [finding, setFinding] = useState(false);
  const destId = destKind === "own" ? ownDestId : recipient?.account_id || "";
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  // Preview and confirm used to fire from the same click, so the fee the
  // aggregator returned was fetched and thrown away without the user ever
  // seeing a number. The preview now parks here as a review step instead.
  const [preview, setPreview] = useState<BookTransferPreview | null>(null);

  const currency = (source.currency || "").toUpperCase();
  const money = (value: unknown): string => {
    if (value == null || String(value).trim() === "") return "";
    return `${formatConvertAmount(String(value))}${currency ? ` ${currency}` : ""}`;
  };

  const findRecipient = async () => {
    setError("");
    setRecipient(null);
    const number = mbokaNumber.replace(/\s+/g, "");
    if (!number) {
      setError("Enter the Mboka number you want to send to.");
      return;
    }
    setFinding(true);
    try {
      const found = await depositAccountsApi.findRecipient(number, source.currency);
      if (found.account_id === source.id) {
        setError("That's this account's own Mboka number. Enter the number you're sending to.");
        return;
      }
      setRecipient(found);
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : "We couldn't look that number up. Try again in a moment.",
      );
    } finally {
      setFinding(false);
    }
  };

  const requestPreview = async () => {
    setError("");
    if (destKind === "mboka" && !recipient) {
      setError("Find the account you're sending to first.");
      return;
    }
    if (!destId || !amount.trim()) {
      setError("Choose a destination and amount.");
      return;
    }
    setBusy(true);
    try {
      setPreview(
        await bookTransfersApi.preview(entityId, source.id, {
          destination_account_id: destId,
          amount: amount.trim(),
          currency: source.currency,
        }),
      );
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : "Couldn't price this move. Try again or contact support.",
      );
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!preview) return;
    setError("");
    setBusy(true);
    try {
      const confirmed = await bookTransfersApi.confirm(entityId, source.id, {
        ...preview,
        destination_account_id: destId,
        amount: amount.trim(),
        currency: source.currency,
        preview_token: preview.preview_token,
      });
      setStatus(String(confirmed.status || "submitted"));
      onDone();
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : "Move failed. Try again or contact support.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (preview) {
    const destination = sameCurrency.find((a) => a.id === destId);
    const toAnother = destKind === "mboka" && recipient && !recipient.is_own ? recipient : null;
    const feeText = feeDisclosureText({
      raw: preview.fee,
      formatted: money(preview.fee),
      whenUnknown: "Shown on your statement once settled",
    });
    const totalText = money(bookTransferTotalDebit(preview));

    return (
      <div className="ep-book-transfer">
        <span className="ep-money-step-label">Step 2 · Review &amp; confirm</span>
        <div className="ep-money-review" role="group" aria-label="Move summary">
          <div className="ep-money-review__row">
            <span className="ep-money-review__k">From</span>
            <span className="ep-money-review__v">
              {source.displayName?.trim()
                ? `${source.displayName.trim()} · ${currency} · ${source.id}`
                : `${currency} account`}
            </span>
          </div>
          <div className="ep-money-review__row">
            <span className="ep-money-review__k">To</span>
            <span className="ep-money-review__v">
              {destKind === "mboka" && recipient
                ? `${recipient.holder_name} · ${mbokaNumber.replace(/\s+/g, "")}`
                : destination
                  ? `${destination.displayName?.trim() || destination.currency} · ${destination.id}`
                  : destId}
            </span>
          </div>
          <div className="ep-money-review__row ep-money-review__row--emphasis">
            <span className="ep-money-review__k">Amount</span>
            <span className="ep-money-review__v ep-money-review__v--mono">
              {money(preview.amount ?? amount.trim())}
            </span>
          </div>
          <FeeDisclosureRows
            fee={feeText}
            total={totalText}
            totalWhenUnknown="Shown on your statement once settled"
          />
        </div>
        <p className="ep-money-hint" role="note">
          {toAnother
            ? `Same currency, no FX. You're sending to ${toAnother.holder_name}. Check the name: a transfer to another Mboka account can't be undone.`
            : "Same currency, no FX. Both accounts are yours, so the money stays with you."}
        </p>
        {error ? (
          <div className="ep-money-banner ep-money-banner--danger" role="alert">
            {error}
          </div>
        ) : null}
        {status ? <p className="ep-muted">Status: {status}</p> : null}
        <div className="ep-modal-actions">
          <button type="button" onClick={() => setPreview(null)} disabled={busy}>
            Back
          </button>
          <button type="button" onClick={submit} disabled={busy}>
            {toAnother ? (busy ? "Sending…" : "Confirm and send") : busy ? "Moving…" : "Confirm move"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ep-book-transfer">
      <p className="ep-fund-chooser__intro">
        Move {source.currency} between your own accounts, or send it to another Mboka account.
        Same currency, no FX.
      </p>
      <label className="ep-field">
        <span>From</span>
        <input
          value={`${source.displayName?.trim() || source.currency} · ${source.id}`}
          disabled
          readOnly
        />
      </label>
      <label className="ep-field">
        <span>Send to</span>
        <select
          aria-label="Send to"
          value={destKind}
          onChange={(e) => {
            setDestKind(e.target.value === "mboka" ? "mboka" : "own");
            setError("");
          }}
          disabled={busy || finding}
        >
          <option value="own" disabled={sameCurrency.length === 0}>
            {sameCurrency.length === 0
              ? `One of my accounts (no other ${source.currency} account)`
              : "One of my accounts"}
          </option>
          <option value="mboka">Another Mboka account</option>
        </select>
      </label>
      {destKind === "own" ? (
        <label className="ep-field">
          <span>To</span>
          <select
            aria-label="To"
            value={ownDestId}
            onChange={(e) => setOwnDestId(e.target.value)}
            disabled={busy}
          >
            {sameCurrency.map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName?.trim() || a.currency} · {a.id}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="ep-field">
            <span>Mboka number</span>
            <input
              aria-label="Mboka number"
              inputMode="text"
              autoComplete="off"
              value={mbokaNumber}
              onChange={(e) => {
                setMbokaNumber(e.target.value);
                // A changed number is a different recipient: look it up again.
                setRecipient(null);
              }}
              disabled={busy || finding}
              placeholder="The recipient's Mboka number"
            />
          </label>
          {recipient ? (
            <p className="ep-money-hint" role="status">
              {recipient.is_own ? "This is one of your accounts: " : "Sending to "}
              <strong>{recipient.holder_name}</strong> · {recipient.currency}
            </p>
          ) : (
            <div className="ep-modal-actions">
              <button
                type="button"
                onClick={() => void findRecipient()}
                disabled={busy || finding || !mbokaNumber.trim()}
              >
                {finding ? "Finding…" : "Find account"}
              </button>
            </div>
          )}
        </>
      )}
      <label className="ep-field">
        <span>Amount</span>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={busy}
          placeholder="0.00"
        />
      </label>
      {error ? <p className="ep-error" role="alert">{error}</p> : null}
      <div className="ep-modal-actions">
        <button type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" onClick={requestPreview} disabled={busy || !destId}>
          {busy ? "Pricing…" : destKind === "mboka" ? "Review transfer" : "Review move"}
        </button>
      </div>
    </div>
  );
}
