"use client";

import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/clipboard";

export type GetPaidRow = { label: string; value: string; copyValue?: string };

export type GetPaidAccount = {
  /** Same key the Accounts screen selects by (`fiat:<id>` / `stablecoin:<id>`). */
  key: string;
  /** e.g. "US Dollar" or "USDC · Stellar". */
  label: string;
  /** e.g. "Bank transfer" or "Stablecoin · Stellar". */
  rail: string;
  flagUrl?: string | null;
  /** Receiving details, grouped (Domestic transfer / International wire / …). */
  sections: { title: string; rows: GetPaidRow[] }[];
  /** False while the partner hasn't issued the details yet (pending account). */
  ready: boolean;
  /** Shown under the details, e.g. a wrong-network warning. */
  note?: string | null;
};

type Props = {
  accounts: GetPaidAccount[];
  /** Opens Payment links. */
  onCreatePaymentLink: () => void;
  /** Opens Accounts — offered when there is nothing to share yet. */
  onOpenAccounts: () => void;
};

/** Only rows a payer needs (they copy); never balances or fees. */
function shareableRows(account: GetPaidAccount): { title: string; rows: GetPaidRow[] }[] {
  return account.sections
    .map((section) => ({ title: section.title, rows: section.rows.filter((r) => r.copyValue) }))
    .filter((section) => section.rows.length > 0);
}

export function getPaidShareText(account: GetPaidAccount): string {
  const lines = [`Payment details — ${account.label}`, account.rail];
  for (const section of shareableRows(account)) {
    lines.push("", section.title);
    for (const row of section.rows) lines.push(`${row.label}: ${row.copyValue ?? row.value}`);
  }
  if (account.note) lines.push("", account.note);
  return lines.join("\n");
}

/**
 * Home → Get paid: pick an account, share its receiving details (copy or the
 * native share sheet), or make a payment link instead.
 */
export default function GetPaidModal({ accounts, onCreatePaymentLink, onOpenAccounts }: Props) {
  const ready = accounts.filter((a) => a.ready);
  const pending = accounts.filter((a) => !a.ready);
  const [selectedKey, setSelectedKey] = useState(ready[0]?.key ?? "");
  const selected = ready.find((a) => a.key === selectedKey) ?? ready[0] ?? null;
  const [copied, setCopied] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async (key: string, value: string) => {
    window.clearTimeout(timer.current);
    if (!(await copyText(value))) {
      setCopied("");
      setCopyFailed(true);
      timer.current = window.setTimeout(() => setCopyFailed(false), 4000);
      return;
    }
    setCopyFailed(false);
    setCopied(key);
    timer.current = window.setTimeout(() => setCopied(""), 1600);
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const share = (account: GetPaidAccount) => {
    const text = getPaidShareText(account);
    if (canShare) {
      navigator.share({ title: `Payment details — ${account.label}`, text }).catch(() => {});
    } else {
      void copy("all", text);
    }
  };

  return (
    <div className="ep-money-flow" data-testid="get-paid">
      <p className="ep-money-hint">
        Share an account&apos;s details with whoever is paying you, or send them a payment link.
      </p>

      {ready.length === 0 ? (
        <div className="ep-money-empty" role="status">
          {accounts.length === 0
            ? "You don't have an account to receive into yet."
            : "Your accounts' receiving details aren't ready yet."}{" "}
          <button type="button" className="ep-money-copy-btn" onClick={onOpenAccounts}>
            Go to Accounts
          </button>
        </div>
      ) : (
        <div className="ep-money-field">
          <span className="ep-money-label" id="get-paid-account-label">
            Receive into
          </span>
          <div className="ep-money-tabs ep-money-tabs--wrap" role="radiogroup" aria-labelledby="get-paid-account-label">
            {ready.map((a) => {
              const active = a.key === selected?.key;
              return (
                <button
                  key={a.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedKey(a.key)}
                  className="ep-money-chip"
                  style={{
                    borderColor: active ? "var(--indigo)" : "transparent",
                    background: active ? "var(--indigo-tint)" : "var(--surface2)",
                  }}
                >
                  {a.flagUrl ? (
                    <span className="ep-money-flag" style={{ backgroundImage: `url(${a.flagUrl})` }} aria-hidden />
                  ) : null}
                  <span className="ep-money-chip__code">{a.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {pending.length > 0 ? (
        <p className="ep-money-step-meta">
          {pending.map((a) => a.label).join(", ")} {pending.length === 1 ? "isn't" : "aren't"} listed — receiving
          details are still being issued.
        </p>
      ) : null}

      {selected ? (
        <>
          <p className="ep-money-step-meta">{selected.rail}</p>
          {shareableRows(selected).map((section) => (
            <div key={section.title} className="ep-money-kv" role="group" aria-label={section.title}>
              <span className="ep-money-label">{section.title}</span>
              {section.rows.map((row) => {
                const key = `${section.title}:${row.label}`;
                return (
                  <div key={key} className="ep-money-kv__row">
                    <span className="ep-money-kv__k">{row.label}</span>
                    <span className="ep-money-kv__v">{row.value}</span>
                    <button
                      type="button"
                      className="ep-money-copy-btn"
                      onClick={() => void copy(key, row.copyValue ?? row.value)}
                      aria-label={copied === key ? `${row.label} copied` : `Copy ${row.label}`}
                    >
                      {copied === key ? "Copied" : "Copy"}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          {selected.note ? <p className="ep-money-hint">{selected.note}</p> : null}
          <div className="ep-bank-pay__tools">
            <button type="button" className="ep-bank-pay__tool" onClick={() => void copy("all", getPaidShareText(selected))}>
              {copied === "all" ? "Copied" : "Copy all"}
            </button>
            <button type="button" className="ep-bank-pay__tool" onClick={() => share(selected)}>
              Share
            </button>
          </div>
        </>
      ) : null}

      {copyFailed ? (
        <p className="ep-bank-pay__copy-error" role="alert">
          Couldn&apos;t copy — select the text and copy it manually.
        </p>
      ) : null}

      <button type="button" className="ep-btn-primary" onClick={onCreatePaymentLink}>
        Create a payment link
      </button>
    </div>
  );
}
