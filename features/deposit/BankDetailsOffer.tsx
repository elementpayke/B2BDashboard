"use client";
import * as React from "react";
import { Notice } from "@/components/patterns/flow";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "./BankDetails";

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
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className="size-5">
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
 * Shown on a fiat account that is open but has no bank details yet. It says
 * what the account can already do, shows its Mboka number, and lets the user
 * generate the bank details when they want to be paid from a bank.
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
  const code = currency.trim().toUpperCase();
  const number = (mbokaNumber || "").trim();

  async function generate() {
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
    <Card aria-labelledby={titleId} className="flex flex-col gap-4 p-4 desktop:flex-row desktop:gap-5 desktop:p-5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        <BankGlyph />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 id={titleId} className="font-display text-title font-bold tracking-title text-foreground">
            Get {code} bank details
          </h2>
          <p className="text-lead leading-body text-muted-foreground">
            This account is open. Bank details let you get paid from a bank, locally or from abroad.
          </p>
        </div>

        <ul aria-label="Available now" className="flex flex-wrap gap-2">
          <li>
            <Badge tone="brand">Move between your accounts</Badge>
          </li>
          <li>
            <Badge tone="brand">{code === "USD" ? "Fund cards" : "Hold a balance"}</Badge>
          </li>
          <li>
            <Badge tone="neutral" dot={false}>
              Bank transfers in: after bank details
            </Badge>
          </li>
        </ul>

        {number ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-4 py-2.5">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-label font-bold uppercase tracking-label text-subtle-foreground">
                Mboka number
              </span>
              <span className="truncate font-mono text-lead tabular-nums text-foreground">{number}</span>
              <span className="text-caption text-muted-foreground">
                Use it to receive from other Mboka accounts.
              </span>
            </div>
            <CopyButton label="Mboka number" value={number} />
          </div>
        ) : null}

        {error ? <Notice tone="danger">{error}</Notice> : null}
        {requested && !error ? (
          <Notice tone="info" role="status">
            Requested. The bank details aren&rsquo;t ready yet. They&rsquo;ll show here once they are issued.
          </Notice>
        ) : null}

        <div>
          <Button onClick={() => void generate()} loading={busy} className="w-full desktop:w-auto">
            {requested ? (busy ? "Checking" : "Check again") : busy ? "Generating" : "Generate bank details"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
