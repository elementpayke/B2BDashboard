"use client";

import * as React from "react";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { emptyPerson, isBlankPerson, runProgress, runStatus, runStatusView, type Person, type Run } from "@/lib/services/sendToMany";
import { clearDraft, loadDraft, type Draft } from "./draft";
import RunDetail from "./RunDetail";
import SendToManyFlow from "./SendToManyFlow";
import { defaultSource, type FundingSource } from "./sources";
import { useRuns } from "./usePayoutRuns";

export type PayoutsScreenProps = {
  sources: FundingSource[];
  /** Business id: scopes the saved draft to this tenant. */
  scopeId?: string | number | null;
  /** Open the "send to many" flow straight away (Home → Bulk payout). */
  startOpen?: boolean;
  /** Called when the flow closes, so the shell can forget `startOpen`. */
  onFlowClosed?: () => void;
};

function when(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** People from a run who failed, as a new draft to send again. */
export function peopleFromFailed(run: Run): Person[] {
  return run.items
    .filter((i) => i.status === "failed")
    .map((i) => ({
      ...emptyPerson(),
      name: i.recipientName || "",
      destination: i.recipientLabel,
      country: i.countryCode || "",
      amount: i.amount,
      currency: i.currency,
      reference: i.reference || "",
    }));
}

export default function PayoutsScreen({ sources, scopeId, startOpen = false, onFlowClosed }: PayoutsScreenProps) {
  const [pickedId, setPickedId] = React.useState<string | null>(null);
  const source = sources.find((s) => s.accountId === pickedId) ?? defaultSource(sources);
  const setSource = (s: FundingSource) => setPickedId(s.accountId);
  const [runId, setRunId] = React.useState<string | null>(null);
  const [flow, setFlow] = React.useState<{ people?: Person[]; label?: string } | null>(startOpen ? {} : null);
  // Re-read the saved draft whenever the flow closes or it's discarded.
  const [draftTick, setDraftTick] = React.useState(0);
  const draft: Draft | null = React.useMemo(
    () => (flow ? null : loadDraft(scopeId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draftTick forces a re-read
    [flow, scopeId, draftTick],
  );

  // Older drafts could hold only blank rows; those aren't worth showing.
  const draftPeople = draft ? draft.people.filter((p) => !isBlankPerson(p)) : [];
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  const discard = () => {
    clearDraft(scopeId);
    setConfirmDiscard(false);
    setDraftTick((t) => t + 1);
  };

  const runs = useRuns(source);

  if (!sources.length) {
    return (
      <div data-slot="payouts-screen" className="flex flex-col gap-5">
        <Title />
        <EmptyState
          title="No account to pay from yet"
          description="Open a USDC · Stellar, USDT or fiat account first. Then you can pay many people at once."
        />
      </div>
    );
  }

  return (
    <div data-slot="payouts-screen" className="flex flex-col gap-5">
      {runId && source ? (
        <RunDetail
          source={source}
          runId={runId}
          onBack={() => setRunId(null)}
          onRetryFailed={(run) => setFlow({ people: peopleFromFailed(run), label: `${run.label || `Payment #${run.id}`} · resend` })}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Title />
            <Button className="rounded-pill px-6" onClick={() => setFlow({})}>
              Send to many
            </Button>
          </div>

          {draft && draftPeople.length ? (
            <section aria-label="Unsent draft" className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4">
              <span className="min-w-0 flex-1">
                <span className="block text-title font-bold">{draft.label || "Unsent payment"}</span>
                <span className="block text-body text-muted-foreground">
                  Draft · {draftPeople.length} {draftPeople.length === 1 ? "person" : "people"} · not sent
                </span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDiscard(true)}>
                Discard
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setFlow({ people: draftPeople, label: draft.label })}>
                Continue
              </Button>
              <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
                <DialogContent
                  title="Discard this draft?"
                  description={`${draft.label || "Unsent payment"} · ${draftPeople.length} ${draftPeople.length === 1 ? "person" : "people"}`}
                  size="sm"
                  footer={
                    <>
                      <DialogClose asChild>
                        <Button variant="secondary">Keep draft</Button>
                      </DialogClose>
                      <Button variant="destructive" onClick={discard}>
                        Discard draft
                      </Button>
                    </>
                  }
                >
                  <p className="text-body-lg">The people you added will be removed. You can’t undo this.</p>
                </DialogContent>
              </Dialog>
            </section>
          ) : null}

          {sources.length > 1 ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Account">
              {sources.map((s) => (
                <button
                  key={s.accountId}
                  type="button"
                  aria-pressed={source?.accountId === s.accountId}
                  onClick={() => setSource(s)}
                  className={
                    source?.accountId === s.accountId
                      ? "inline-flex h-11 cursor-pointer items-center rounded-pill border border-primary bg-primary px-4 font-display text-body font-semibold text-primary-foreground outline-none focus-visible:shadow-focus"
                      : "inline-flex h-11 cursor-pointer items-center rounded-pill border border-border bg-card px-4 font-display text-body font-semibold text-foreground outline-none focus-visible:shadow-focus"
                  }
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : null}

          {runs.isPending ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading payments">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-18 w-full rounded-2xl" />
              ))}
            </div>
          ) : runs.isError ? (
            <EmptyState
              tone="error"
              title="We couldn’t load your payments"
              description={runs.error.message}
              action={<Button onClick={() => runs.refetch()}>Try again</Button>}
            />
          ) : runs.data.length === 0 ? (
            <EmptyState
              title="No payments to many people yet"
              description="Pay your team or suppliers in one go: upload a payroll file or paste rows from a spreadsheet."
            />
          ) : (
            <section aria-label="Payments" className="overflow-hidden rounded-2xl border border-border bg-card">
              {runs.data.map((run) => (
                <RunRow key={run.id} run={run} onOpen={() => setRunId(run.id)} />
              ))}
            </section>
          )}
        </>
      )}

      {flow ? (
        <SendToManyFlow
          sources={sources}
          initialSource={source}
          scopeId={scopeId}
          initialPeople={flow.people}
          initialLabel={flow.label}
          onClose={() => {
            setFlow(null);
            onFlowClosed?.();
          }}
          onFollow={(run, s) => {
            setSource(s);
            setRunId(run.id);
            setFlow(null);
            onFlowClosed?.();
          }}
        />
      ) : null}
    </div>
  );
}

function Title() {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="font-display text-page font-bold tracking-display">Payouts</h1>
      <p className="text-body-lg text-muted-foreground">Pay many people at once, each in their own currency.</p>
    </div>
  );
}

function RunRow({ run, onOpen }: { run: Run; onOpen: () => void }) {
  const status = runStatusView(runStatus(run));
  const progress = runProgress(run);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-18 w-full cursor-pointer items-center gap-3 border-b border-border px-5 py-3 text-left outline-none last:border-b-0 hover:bg-muted focus-visible:shadow-focus"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-title font-bold">{run.label || `Payment #${run.id}`}</span>
        <span className="block truncate text-body text-muted-foreground">
          {when(run.createdAt)} · {progress.paid} of {progress.total} paid
          {progress.failed ? ` · ${progress.failed} failed` : ""}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {run.totalDebit ? <Amount value={run.totalDebit} currency={run.sourceCurrency || ""} size="sm" /> : <span className="font-mono text-body">—</span>}
        <Badge tone={status.tone}>{status.label}</Badge>
      </span>
    </button>
  );
}
