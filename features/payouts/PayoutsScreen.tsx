"use client";

import * as React from "react";
import type { FinancialAccount } from "@/lib/services/entities";
import type { RunRow } from "@/lib/services/payoutRuns";
import RunBuilder from "./RunBuilder";
import RunDetail from "./RunDetail";
import RunsList from "./RunsList";
import { clearRunDraft, loadRunDraft, type RunDraft } from "./runDraft";

export type PayoutsView =
  | { kind: "list" }
  | { kind: "builder"; seedRows?: RunRow[]; name?: string; fromDraft?: boolean }
  | { kind: "detail"; batchId: string };

export type PayoutsScreenProps = {
  /** Ready USDC (Stellar) balances a run can be paid from. */
  sourceAccounts: FinancialAccount[];
  /** Business id: scopes the draft kept in this tab. */
  scopeId?: string | number | null;
  initialView?: PayoutsView;
};

/**
 * Batch payouts, redesigned as payout runs: list → builder → run detail.
 * Rendered by the dashboard shell as the Payouts screen.
 */
export default function PayoutsScreen({ sourceAccounts, scopeId, initialView }: PayoutsScreenProps) {
  const [view, setViewState] = React.useState<PayoutsView>(initialView ?? { kind: "list" });
  const [accountId, setAccountId] = React.useState(sourceAccounts[0]?.id ?? "");
  const [draft, setDraft] = React.useState<RunDraft | null>(() => loadRunDraft(scopeId));
  const account = sourceAccounts.find((a) => a.id === accountId) ?? sourceAccounts[0] ?? null;

  const setView = (next: PayoutsView) => {
    // The builder saves as you type; re-read so the list shows the latest draft.
    if (next.kind === "list") setDraft(loadRunDraft(scopeId));
    setViewState(next);
  };

  // Each view starts at the top: the builder and detail are long pages.
  React.useEffect(() => {
    if (typeof window !== "undefined" && typeof window.scrollTo === "function") window.scrollTo({ top: 0 });
  }, [view.kind]);

  if (view.kind === "builder") {
    const fromDraft = view.fromDraft ? draft : null;
    return (
      <RunBuilder
        key={view.fromDraft ? "draft" : (view.name ?? "new")}
        sourceAccounts={sourceAccounts}
        scopeId={scopeId}
        initialName={fromDraft?.name ?? view.name}
        initialRows={fromDraft?.rows ?? view.seedRows}
        initialSourceAccountId={fromDraft?.sourceAccountId ?? account?.id}
        onCancel={() => setView({ kind: "list" })}
        onSubmitted={(batch, paidFrom) => {
          setAccountId(paidFrom.id);
          setView({ kind: "detail", batchId: batch.batch_id });
        }}
      />
    );
  }

  if (view.kind === "detail" && account) {
    return (
      <RunDetail
        account={account}
        batchId={view.batchId}
        onBack={() => setView({ kind: "list" })}
        onRetryRows={(rows) =>
          setView({ kind: "builder", seedRows: rows, name: `Run #${view.batchId} resend` })
        }
      />
    );
  }

  return (
    <RunsList
      sourceAccounts={sourceAccounts}
      account={account}
      onAccountChange={setAccountId}
      draft={draft}
      onNewRun={() => setView({ kind: "builder" })}
      onResumeDraft={() => setView({ kind: "builder", fromDraft: true })}
      onDiscardDraft={() => {
        clearRunDraft(scopeId);
        setDraft(null);
      }}
      onOpenRun={(batchId) => setView({ kind: "detail", batchId })}
    />
  );
}
