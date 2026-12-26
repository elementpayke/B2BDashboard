"use client";
import * as React from "react";
import { Notice } from "@/components/patterns/flow";
import { Button } from "@/components/ui/Button";
import { copyText } from "@/lib/clipboard";

export type BankDetailsOfferProps = {
  /** ISO currency of the account, e.g. "USD". */
  currency: string;
  /** The account's Mboka number, when it has one. Shown with a copy action. */
  mbokaNumber?: string | null;
  /**
   * Ask for the bank details. Resolves `true` when they are ready (the caller
   * will re-render without this offer) and `false` when the request went
   * through but the details aren't issued yet. Rejects with a user-safe message.
   */
  onGenerate: () => Promise<boolean>;
  /**
   * Look again without asking again: after a request that didn't produce the
   * details yet, "Check again" calls this (a plain refresh) so the provider
   * is never asked to generate twice. Resolves `true` when they are ready.
   */
  onCheck: () => Promise<boolean>;
};

function BankGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className="size-4">
      <path
        d="M3 9.5 12 4l9 5.5M5 10v7m4.5-7v7m5-7v7M19 10v7M3.5 20h17"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * One quiet row inside the account's balance card, for a fiat account that is
 * open but has no bank details yet: its Mboka number (copyable) and the action
 * that generates the bank details when the user wants to be paid from a bank.
 */
export default function BankDetailsOffer({
  currency,
  mbokaNumber,
  onGenerate,
  onCheck,
}: BankDetailsOfferProps) {
  const titleId = React.useId();
  const [busy, setBusy] = React.useState(false);
  const [requested, setRequested] = React.useState(false);
  const [error, setError] = React.useState("");
  const [copied, setCopied] = React.useState(false);
  const code = currency.trim().toUpperCase();
  const number = (mbokaNumber || "").trim();

  React.useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);

  async function act() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      // Once requested, only look: generating is charged for, so never twice.
      const ready = requested ? await onCheck() : await onGenerate();
      setRequested(!ready);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't request the bank details. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-xl bg-muted p-3 desktop:flex-row desktop:items-center desktop:justify-between desktop:gap-4 desktop:px-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <BankGlyph />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p id={titleId} className="m-0 font-display text-body-lg font-bold text-foreground">
              Get paid from a bank
            </p>
            <p className="m-0 text-body leading-snug text-muted-foreground">
              You can already send to and receive from other Mboka accounts
              {number ? (
                <>
                  {" "}
                  with your Mboka number{" "}
                  <span className="font-mono tabular-nums text-foreground">{number}</span>
                </>
              ) : null}
              . Generate {code} bank details to get paid from a bank, locally or from abroad.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {number ? (
            <Button
              variant="secondary"
              size="sm"
              className="min-h-11 desktop:min-h-9"
              aria-label={copied ? "Mboka number copied" : "Copy Mboka number"}
              onClick={async () => setCopied(await copyText(number))}
            >
              {copied ? "Copied" : "Copy number"}
            </Button>
          ) : null}
          <Button size="sm" className="min-h-11 desktop:min-h-9" onClick={() => void act()} loading={busy}>
            {requested ? (busy ? "Checking" : "Check again") : busy ? "Generating" : "Generate bank details"}
          </Button>
        </div>
      </div>

      {error ? <Notice tone="danger">{error}</Notice> : null}
      {requested && !error ? (
        <Notice tone="info" role="status">
          Requested. The bank details aren&rsquo;t ready yet. They&rsquo;ll show here once they are issued.
        </Notice>
      ) : null}
    </div>
  );
}
