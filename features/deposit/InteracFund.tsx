"use client";
import * as React from "react";
import { Notice } from "@/components/patterns/flow";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Amount, formatAmount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { usePaymentRequest, useRecentPaymentRequests } from "@/lib/hooks/usePaymentRequest";
import {
  INTERAC_MAX_AMOUNT,
  INTERAC_MIN_AMOUNT,
  INTERAC_NOTE_MAX,
  INTERAC_NOTE_MIN,
  PAYMENT_REQUEST_PHASE_LABEL,
  PAYMENT_REQUEST_PHASE_TONE,
  paymentRequestPhase,
} from "@/lib/services/paymentRequests";
import DepositStatus from "./DepositStatus";
import type { InteracAccount } from "./types";

export type InteracFundProps = {
  account: InteracAccount;
  /** Business name, sent as the payer name. */
  payerName: string;
  defaultEmail: string;
  onBack: () => void;
  onDone: () => void;
  onHelp?: () => void;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Requests already sent from this account, so the user can see what's outstanding. */
function RecentRequests({ entityId, accountId }: { entityId: string; accountId: string }) {
  const recent = useRecentPaymentRequests(entityId, accountId);
  let body: React.ReactNode;
  if (recent.isPending) {
    body = (
      <div className="flex flex-col gap-2" aria-label="Loading recent requests">
        <Skeleton className="h-11 w-full rounded-xl" />
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
    );
  } else if (recent.isError) {
    body = (
      <EmptyState
        tone="error"
        className="py-6"
        title="Couldn’t load your requests"
        description="Your requests are safe. Check your connection and try again."
        action={
          <Button variant="secondary" className="rounded-pill px-5" onClick={() => void recent.refetch()}>
            Try again
          </Button>
        }
      />
    );
  } else if (recent.data.length === 0) {
    body = (
      <EmptyState
        className="py-6"
        title="No Interac requests yet"
        description="Requests you send from this account show up here with their status."
      />
    );
  } else {
    body = (
      <ul className="flex flex-col divide-y divide-border">
        {recent.data.map((r) => {
          const phase = paymentRequestPhase(r.status);
          return (
            <li key={r.id} className="flex min-h-11 items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 flex-col text-left">
                {r.amount ? (
                  <Amount value={r.amount} currency={r.currency || "CAD"} decimals={2} />
                ) : (
                  <span className="text-body text-muted-foreground">—</span>
                )}
                <span className="truncate text-body text-muted-foreground">{r.payer?.email || r.narration || "Interac request"}</span>
              </div>
              <Badge tone={PAYMENT_REQUEST_PHASE_TONE[phase]}>{PAYMENT_REQUEST_PHASE_LABEL[phase]}</Badge>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <section aria-label="Recent Interac requests" className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5 desktop:p-6">
      <h2 className="text-body-lg font-semibold text-foreground">Recent requests</h2>
      {body}
    </section>
  );
}

/** Fund a CAD account by emailing an Interac e-Transfer request (Mboka payment requests). */
export default function InteracFund(p: InteracFundProps) {
  const pr = usePaymentRequest(p.account.entityId, p.account.id);
  const [amount, setAmount] = React.useState("");
  const [email, setEmail] = React.useState(p.defaultEmail);
  const [note, setNote] = React.useState("");

  const value = Number(amount.replace(/,/g, ""));
  const amountEntered = Number.isFinite(value) && value > 0;
  const amountOk = amountEntered && value >= INTERAC_MIN_AMOUNT && value <= INTERAC_MAX_AMOUNT;
  const emailOk = EMAIL_RE.test(email.trim());
  const noteText = note.trim();
  const noteOk = noteText.length === 0 || noteText.length >= INTERAC_NOTE_MIN;
  const amountText = amountOk ? `${formatAmount(value, 2)} CAD` : "";

  if (pr.request && pr.stage) {
    return (
      <DepositStatus
        kind={pr.stage === "waiting" ? "waiting-email" : pr.stage}
        staleNote={pr.statusError ? "We couldn’t check the latest status. We’ll keep trying." : null}
        paidText={pr.request.amount ? `${formatAmount(pr.request.amount, 2)} ${pr.request.currency || "CAD"}` : amountText}
        intoLabel={p.account.label}
        payerLabel={pr.request.payer?.email || email.trim()}
        providerLabel="Interac"
        reference={pr.request.reference_number}
        referenceLabel="Interac reference"
        failureMessage={
          pr.stage === "expired"
            ? null
            : pr.request.failure?.code
              ? `The request ended: ${pr.request.failure.code.replace(/_/g, " ")}. No money moved.`
              : "The Interac request was declined or not accepted in time. No money moved."
        }
        onDone={p.onDone}
        onRetry={pr.stage === "failed" || pr.stage === "expired" ? pr.reset : undefined}
        onHelp={p.onHelp}
      />
    );
  }

  return (
    <>
      <div className="flex flex-col items-center gap-2 text-center">
        <h1
          id="deposit-flow-title"
          className="font-display text-page font-bold leading-heading tracking-display text-foreground desktop:text-hero"
        >
          Fund by Interac
        </h1>
        <p className="text-lead leading-body text-muted-foreground desktop:text-title">
          Into your {p.account.label}. We email an Interac request to accept from a Canadian bank.
        </p>
      </div>

      <section aria-label="Interac request" className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 desktop:p-6">
        <Field
          label="Amount (CAD)"
          className="items-center text-center"
          error={
            amountEntered && !amountOk
              ? `Interac requests are ${formatAmount(INTERAC_MIN_AMOUNT, 2)} to ${formatAmount(INTERAC_MAX_AMOUNT, 2)} CAD.`
              : undefined
          }
        >
          <Input
            className="h-16 border-0 bg-transparent text-center font-display text-hero font-bold tracking-display desktop:text-hero"
            inputMode="decimal"
            placeholder="0.00"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
          />
        </Field>
        <p className="-mt-3 text-center text-body text-muted-foreground">
          Any fee is shown in Transactions once the payment settles.
        </p>
        <div className="border-t border-border pt-5">
          <Field
            label="Send the request to"
            hint="Your email, filled in. Change it if the money comes from someone else."
            error={email.trim() && !emailOk ? "Enter a valid email address." : undefined}
          >
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </div>
        <Field
          label="Note"
          hint="Shown to the payer in the Interac email."
          error={noteOk ? undefined : `Use at least ${INTERAC_NOTE_MIN} characters, or leave it empty.`}
        >
          <Input maxLength={INTERAC_NOTE_MAX} placeholder="e.g. March top-up" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </section>

      {pr.error ? <Notice tone="danger">{pr.error}</Notice> : null}

      <div className="flex justify-center gap-2.5">
        <Button variant="secondary" className="rounded-pill px-5" onClick={p.onBack}>
          <span aria-hidden>←</span> Back
        </Button>
        <Button
          className="rounded-pill px-7"
          disabled={!amountOk || !emailOk || !noteOk}
          loading={pr.sending}
          onClick={() =>
            pr.send({
              method: "interac",
              amount: value.toFixed(2),
              narration: noteText || `Fund ${p.account.label}`,
              payer: { name: p.payerName, email: email.trim() },
            })
          }
        >
          Send request
        </Button>
      </div>
      <RecentRequests entityId={p.account.entityId} accountId={p.account.id} />
    </>
  );
}
