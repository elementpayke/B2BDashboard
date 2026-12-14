"use client";

import * as React from "react";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import type { FinancialAccount } from "@/lib/services/entities";
import { explainPayoutFailure, payoutMethodLabel, type MixedPayoutBatchItem } from "@/lib/services/payoutBatches";
import {
  describeRunStatus,
  isRunActive,
  ROW_STATUS_VIEW,
  rowStatusKey,
  rowsForRetry,
  runExportCsv,
  runProgress,
  type RowStatusKey,
  type RunRow,
} from "@/lib/services/payoutRuns";
import { downloadTextFile, FilterChip, ProgressBar } from "./parts";
import { usePayoutRun } from "./usePayoutRuns";

type Filter = "all" | RowStatusKey;

export type RunDetailProps = {
  account: FinancialAccount;
  batchId: string;
  onBack: () => void;
  /** Start a new draft with these rows (failed rows to fix and send again). */
  onRetryRows: (rows: RunRow[]) => void;
};

function formatWhen(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function explorerUrl(hash: string, network: string): string {
  const testnet = !/public|mainnet/i.test(network) && process.env.NEXT_PUBLIC_STELLAR_NETWORK !== "public";
  return `https://stellar.expert/explorer/${testnet ? "testnet" : "public"}/tx/${encodeURIComponent(hash)}`;
}

export default function RunDetail({ account, batchId, onBack, onRetryRows }: RunDetailProps) {
  const query = usePayoutRun(account, batchId);
  const [filter, setFilter] = React.useState<Filter>("all");
  const [search, setSearch] = React.useState("");

  if (query.isPending) {
    return (
      <div data-slot="run-detail" className="flex flex-col gap-4" aria-busy>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }
  if (query.isError && !query.data) {
    return (
      <Card data-slot="run-detail">
        <EmptyState
          tone="error"
          title="Couldn't load this run"
          description={query.error.message}
          action={
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onBack}>Back to runs</Button>
              <Button onClick={() => void query.refetch()}>Try again</Button>
            </div>
          }
        />
      </Card>
    );
  }

  const batch = query.data;
  const status = describeRunStatus(batch.status);
  const progress = runProgress(batch.items);
  const active = isRunActive(batch);
  const needsAttention = progress.failed + progress.returned;
  const needle = search.trim().toLowerCase();
  const items = batch.items.filter((i) => {
    if (filter !== "all" && rowStatusKey(i.status) !== filter) return false;
    if (!needle) return true;
    return [i.recipient_name, i.recipient_label, i.network, String(i.row_index)]
      .some((v) => (v || "").toLowerCase().includes(needle));
  });

  return (
    <div data-slot="run-detail" className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 desktop:flex-row desktop:items-end desktop:justify-between">
        <div className="min-w-0">
          <Button variant="link" onClick={onBack}>← All runs</Button>
          <h1 className="flex flex-wrap items-center gap-3 font-display text-page-sm font-bold tracking-heading text-foreground">
            Run #{batch.batch_id}
            <Badge tone={status.tone}>{status.label}</Badge>
          </h1>
          <p className="mt-1 text-body-lg text-muted-foreground">
            {batch.total_items} payouts{formatWhen(batch.created_at) ? ` · started ${formatWhen(batch.created_at)}` : ""}
            {formatWhen(batch.finished_at) ? ` · finished ${formatWhen(batch.finished_at)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => downloadTextFile(runExportCsv(batch), `mboka-run-${batch.batch_id}.csv`)}
          >
            Export CSV
          </Button>
          {needsAttention && !active ? (
            <Button size="sm" onClick={() => onRetryRows(rowsForRetry(batch.items))}>
              Fix and resend {needsAttention} failed
            </Button>
          ) : null}
        </div>
      </header>

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-display text-title font-bold text-foreground">
            {progress.paid} of {progress.total} paid
          </p>
          {query.isError ? (
            <p role="status" className="text-body text-warning-text">
              Couldn’t refresh just now. Showing the last known status.
            </p>
          ) : active ? (
            <p className="text-body text-muted-foreground" aria-live="polite">
              Updating automatically{query.isFetching ? "…" : ""}
            </p>
          ) : null}
        </div>
        <ProgressBar value={progress.done} max={progress.total} label="Run progress" />
        <dl className="grid grid-cols-2 gap-3 desktop:grid-cols-4">
          {(["paid", "sending", "queued", "failed"] as const).map((k) => (
            <div key={k} className="rounded-xl bg-muted px-3 py-2">
              <dt className="text-caption text-muted-foreground">{ROW_STATUS_VIEW[k].label}</dt>
              <dd className="font-mono text-title font-bold tabular-nums text-foreground">{progress[k]}</dd>
            </div>
          ))}
        </dl>
        {needsAttention ? (
          <p className="rounded-xl bg-warning-tint px-4 py-3 text-body text-warning-text">
            {needsAttention} {needsAttention === 1 ? "payout needs" : "payouts need"} attention. Open a row to see why, then
            fix and resend {active ? "once the run finishes" : "with the button above"}.
          </p>
        ) : null}
      </Card>

      <Card>
        <div className="flex flex-col gap-3 px-4 pt-4 desktop:flex-row desktop:items-center desktop:justify-between">
          <div className="flex flex-wrap gap-2">
            <FilterChip active={filter === "all"} count={progress.total} onClick={() => setFilter("all")}>All</FilterChip>
            <FilterChip active={filter === "failed"} count={progress.failed} onClick={() => setFilter("failed")}>Failed</FilterChip>
            <FilterChip active={filter === "sending"} count={progress.sending} onClick={() => setFilter("sending")}>Sending</FilterChip>
            <FilterChip active={filter === "paid"} count={progress.paid} onClick={() => setFilter("paid")}>Paid</FilterChip>
          </div>
          <input
            type="search"
            aria-label="Search this run"
            placeholder="Search name, phone or wallet"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 w-full rounded-md border border-input bg-input-background px-3 text-body text-foreground outline-none focus-visible:border-ring focus-visible:shadow-focus desktop:w-72"
          />
        </div>
        {items.length ? (
          <ul className="divide-y divide-border px-4 py-2" aria-label="Payouts in this run">
            {items.map((item) => (
              <RunItem key={`${item.row_index}-${item.id ?? ""}`} item={item} network={account.network} />
            ))}
          </ul>
        ) : (
          <p className="px-4 py-10 text-center text-body-lg text-muted-foreground">No payouts match.</p>
        )}
      </Card>
    </div>
  );
}

function RunItem({ item, network }: { item: MixedPayoutBatchItem; network: string }) {
  const [open, setOpen] = React.useState(false);
  const key = rowStatusKey(item.status);
  const view = ROW_STATUS_VIEW[key];
  const reason = key === "failed" || key === "returned"
    ? explainPayoutFailure(item.failure_code, item.rail) || item.last_error || "This payout didn't go through."
    : null;
  const detailId = `run-item-${item.row_index}`;
  return (
    <li className="py-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left outline-none focus-visible:shadow-focus"
      >
        <span className="w-6 shrink-0 font-mono text-caption text-subtle-foreground tabular-nums">{item.row_index}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body-lg font-semibold text-foreground">
            {item.recipient_name || item.recipient_label}
          </span>
          <span className="block truncate font-mono text-caption text-muted-foreground">
            {payoutMethodLabel(item.rail, item.network)} · {item.recipient_label}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 desktop:flex-row desktop:items-center desktop:gap-3">
          <Amount value={item.amount} currency={item.currency} size="sm" />
          <Badge tone={view.tone}>{view.label}</Badge>
        </span>
      </button>
      {open ? (
        <div id={detailId} className="ml-11 mt-2 flex flex-col gap-1 rounded-xl bg-muted px-4 py-3 text-body">
          {reason ? <p className="font-semibold text-destructive-text">{reason}</p> : null}
          <p className="text-muted-foreground">Status from the rail: {item.status || "unknown"}</p>
          {item.failure_code ? <p className="font-mono text-caption text-muted-foreground">Code: {item.failure_code}</p> : null}
          {item.tx_hash ? (
            <a
              className="min-h-11 py-2 font-mono text-caption text-link underline-offset-4 hover:underline"
              href={explorerUrl(item.tx_hash, network)}
              target="_blank"
              rel="noreferrer"
            >
              View transaction {item.tx_hash.slice(0, 10)}…
            </a>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
