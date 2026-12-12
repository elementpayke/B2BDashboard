"use client";

import * as React from "react";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import type { FinancialAccount } from "@/lib/services/entities";
import type { MixedPayoutBatch } from "@/lib/services/payoutBatches";
import { describeRunStatus, isBlankRunRow, isRunActive, runProgress } from "@/lib/services/payoutRuns";
import { FilterChip, ProgressBar } from "./parts";
import type { RunDraft } from "./runDraft";
import { usePayoutRuns } from "./usePayoutRuns";

type Tab = "all" | "processing" | "attention" | "completed";

function tabOf(batch: MixedPayoutBatch): Exclude<Tab, "all"> {
  if (isRunActive(batch)) return "processing";
  const s = (batch.status || "").toLowerCase();
  if (s === "completed") return "completed";
  return "attention";
}

export type RunsListProps = {
  sourceAccounts: FinancialAccount[];
  account: FinancialAccount | null;
  onAccountChange: (id: string) => void;
  draft: RunDraft | null;
  onNewRun: () => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onOpenRun: (batchId: string) => void;
};

export default function RunsList({
  sourceAccounts,
  account,
  onAccountChange,
  draft,
  onNewRun,
  onResumeDraft,
  onDiscardDraft,
  onOpenRun,
}: RunsListProps) {
  const runs = usePayoutRuns(account);
  const [tab, setTab] = React.useState<Tab>("all");
  const list = runs.data ?? [];
  const counts = list.reduce(
    (acc, b) => {
      acc[tabOf(b)] += 1;
      return acc;
    },
    { processing: 0, attention: 0, completed: 0 } as Record<Exclude<Tab, "all">, number>,
  );
  const shown = tab === "all" ? list : list.filter((b) => tabOf(b) === tab);
  const draftRows = draft ? draft.rows.filter((r) => !isBlankRunRow(r)).length : 0;

  return (
    <div data-slot="runs-list" className="flex flex-col gap-5">
      <PageHeader
        title="Payouts"
        description="Pay many people at once by wallet or mobile money, then track every payout."
        actions={<Button onClick={onNewRun} disabled={!sourceAccounts.length}>New payout run</Button>}
      />

      {draft && draftRows > 0 ? (
        <Card className="flex flex-col gap-3 p-5 desktop:flex-row desktop:items-center desktop:justify-between">
          <div>
            <p className="font-display text-title font-bold text-foreground">{draft.name}</p>
            <p className="text-body text-muted-foreground">
              Draft · {draftRows} {draftRows === 1 ? "payout" : "payouts"} · kept in this browser tab
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onDiscardDraft}>Discard</Button>
            <Button variant="secondary" size="sm" onClick={onResumeDraft}>Continue draft</Button>
          </div>
        </Card>
      ) : null}

      {sourceAccounts.length > 1 ? (
        <label className="flex items-center gap-3 text-body text-muted-foreground">
          Runs paid from
          <select
            value={account?.id ?? ""}
            onChange={(e) => onAccountChange(e.target.value)}
            className="h-11 rounded-md border border-input bg-input-background px-2 text-body text-foreground"
          >
            {sourceAccounts.map((a) => (
              <option key={a.id} value={a.id}>{`${a.currency} · ${a.network}`}</option>
            ))}
          </select>
        </label>
      ) : null}

      <Card>
        <div className="flex flex-wrap gap-2 px-4 pt-4">
          <FilterChip active={tab === "all"} count={list.length} onClick={() => setTab("all")}>All</FilterChip>
          <FilterChip active={tab === "attention"} count={counts.attention} onClick={() => setTab("attention")}>Needs attention</FilterChip>
          <FilterChip active={tab === "processing"} count={counts.processing} onClick={() => setTab("processing")}>Processing</FilterChip>
          <FilterChip active={tab === "completed"} count={counts.completed} onClick={() => setTab("completed")}>Completed</FilterChip>
        </div>
        {!sourceAccounts.length ? (
          <EmptyState
            title="Open a USDC balance first"
            description="Payout runs are paid from a ready USDC (Stellar) balance. Open one under Accounts."
          />
        ) : runs.isPending ? (
          <div className="flex flex-col gap-3 p-4" aria-busy>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : runs.isError ? (
          <EmptyState
            tone="error"
            title="Couldn't load your runs"
            description={runs.error.message}
            action={<Button variant="secondary" onClick={() => void runs.refetch()}>Try again</Button>}
          />
        ) : !shown.length ? (
          <EmptyState
            title={tab === "all" ? "No payout runs yet" : "Nothing here"}
            description={
              tab === "all"
                ? "Upload a file or paste rows from a spreadsheet to pay many people in one go."
                : "Runs show up here as their status changes."
            }
            action={tab === "all" ? <Button variant="secondary" onClick={onNewRun}>Start a run</Button> : undefined}
          />
        ) : (
          <ul className="divide-y divide-border px-4 py-2" aria-label="Payout runs">
            {shown.map((b) => (
              <RunListItem key={b.batch_id} batch={b} onOpen={() => onOpenRun(b.batch_id)} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function RunListItem({ batch, onOpen }: { batch: MixedPayoutBatch; onOpen: () => void }) {
  const status = describeRunStatus(batch.status);
  const progress = runProgress(batch.items);
  const total = batch.items.length ? batch.items.length : batch.total_items;
  const when = batch.created_at ? new Date(batch.created_at) : null;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full cursor-pointer flex-col gap-2 py-3 text-left outline-none focus-visible:shadow-focus desktop:flex-row desktop:items-center desktop:gap-4"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body-lg font-semibold text-foreground">Run #{batch.batch_id}</span>
          <span className="block text-caption text-muted-foreground">
            {when && !Number.isNaN(when.getTime())
              ? when.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
              : "—"}
            {" · "}
            {batch.stellar_item_count} wallet · {batch.fiat_item_count} mobile money
          </span>
        </span>
        <span className="flex w-full items-center gap-3 desktop:w-56">
          <ProgressBar value={progress.paid} max={total} label={`Run ${batch.batch_id} paid`} />
          <span className="whitespace-nowrap font-mono text-caption tabular-nums text-muted-foreground">
            {progress.paid}/{total}
          </span>
        </span>
        <span className="desktop:w-32 desktop:text-right">
          {batch.total_value_usdc ? <Amount value={batch.total_value_usdc} currency="USDC" size="sm" /> : null}
        </span>
        <Badge tone={status.tone}>{status.label}</Badge>
      </button>
    </li>
  );
}
