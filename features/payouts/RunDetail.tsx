"use client";

import * as React from "react";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  explainItemFailure,
  itemStatusView,
  runProgress,
  runStatus,
  runStatusView,
  sendToManyApi,
  type Run,
  type RunItem,
} from "@/lib/services/sendToMany";
import { cn } from "@/lib/utils";
import { saveBlob, shareOrSave } from "./download";
import type { FundingSource } from "./sources";
import { pctClass } from "./SendToManyFlow";
import { useRun } from "./usePayoutRuns";

type Filter = "all" | "completed" | "processing" | "failed";

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  );
}

function when(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function bucket(item: RunItem): Exclude<Filter, "all"> {
  if (item.status === "completed") return "completed";
  if (item.status === "failed") return "failed";
  return "processing";
}

export type RunDetailProps = {
  source: FundingSource;
  runId: string;
  onBack: () => void;
  /** Re-send the people who failed as a new payment. */
  onRetryFailed?: (run: Run) => void;
};

export default function RunDetail({ source, runId, onBack, onRetryFailed }: RunDetailProps) {
  const query = useRun(source, runId);
  const [filter, setFilter] = React.useState<Filter>("all");
  const [open, setOpen] = React.useState<RunItem | null>(null);
  const [exporting, setExporting] = React.useState<"pdf" | "csv" | null>(null);
  const [exportError, setExportError] = React.useState<string | null>(null);

  const doExport = async (format: "pdf" | "csv") => {
    setExporting(format);
    setExportError(null);
    try {
      const { blob, filename } = await sendToManyApi.exportRun(source.entityId, source.accountId, runId, format);
      saveBlob(blob, filename || `mboka-run-${runId}.${format}`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "The download didn’t work. Try again.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div data-slot="run-detail" className="flex flex-col gap-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 self-start font-display text-body-lg font-bold text-link outline-none focus-visible:shadow-focus"
      >
        <span aria-hidden>←</span> All payments
      </button>

      {query.isPending ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading payment">
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-60 w-full rounded-2xl" />
        </div>
      ) : query.isError ? (
        <EmptyState
          tone="error"
          title="We couldn’t load this payment"
          description={query.error.message}
          action={<Button onClick={() => query.refetch()}>Try again</Button>}
        />
      ) : (
        <RunBody
          run={query.data}
          filter={filter}
          onFilter={setFilter}
          onOpen={setOpen}
          exporting={exporting}
          exportError={exportError}
          onExport={doExport}
          onRetryFailed={onRetryFailed}
        />
      )}

      <Dialog open={open !== null} onOpenChange={(v) => !v && setOpen(null)}>
        {open && query.data ? <ReceiptDialog run={query.data} item={open} source={source} /> : null}
      </Dialog>
    </div>
  );
}

function RunBody({
  run,
  filter,
  onFilter,
  onOpen,
  exporting,
  exportError,
  onExport,
  onRetryFailed,
}: {
  run: Run;
  filter: Filter;
  onFilter: (f: Filter) => void;
  onOpen: (item: RunItem) => void;
  exporting: "pdf" | "csv" | null;
  exportError: string | null;
  onExport: (format: "pdf" | "csv") => void;
  onRetryFailed?: (run: Run) => void;
}) {
  const status = runStatusView(runStatus(run));
  const progress = runProgress(run);
  const counts: Record<Filter, number> = {
    all: run.items.length,
    completed: run.items.filter((i) => bucket(i) === "completed").length,
    processing: run.items.filter((i) => bucket(i) === "processing").length,
    failed: run.items.filter((i) => bucket(i) === "failed").length,
  };
  const shown = filter === "all" ? run.items : run.items.filter((i) => bucket(i) === filter);
  const filters: Array<[Filter, string]> = [
    ["all", "Everyone"],
    ["completed", "Paid"],
    ["processing", "Sending"],
    ["failed", "Failed"],
  ];
  return (
    <>
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-page font-bold tracking-display">{run.label || `Payment #${run.id}`}</h1>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="text-body-lg text-muted-foreground">
          {run.totalItems} people · {when(run.createdAt)}
          {run.sourceCurrency ? ` · from ${run.sourceCurrency}${run.sourceNetwork ? ` · ${run.sourceNetwork}` : ""}` : ""}
        </p>
      </header>

      <section aria-label="Progress" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="grid grid-cols-2 gap-4 desktop:grid-cols-4">
          <Stat label="Paid" value={`${progress.paid} of ${progress.total}`} />
          <Stat label="Sending" value={String(progress.sending + progress.queued)} />
          <Stat label="Failed" value={String(progress.failed)} />
          <div className="flex flex-col gap-0.5">
            <span className="text-dense text-muted-foreground">Total debit</span>
            {run.totalDebit ? (
              <Amount value={run.totalDebit} currency={run.sourceCurrency || ""} size="md" />
            ) : (
              <span className="font-mono text-lead">—</span>
            )}
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="People paid"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.paid}
          className="h-2.5 overflow-hidden rounded-pill bg-muted"
        >
          <div className={cn("h-full rounded-pill bg-primary transition-[width] duration-250 ease-standard motion-reduce:transition-none", pctClass(progress.pct))} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" loading={exporting === "pdf"} disabled={exporting !== null} onClick={() => onExport("pdf")}>
            Download PDF
          </Button>
          <Button variant="secondary" size="sm" loading={exporting === "csv"} disabled={exporting !== null} onClick={() => onExport("csv")}>
            Download CSV
          </Button>
          {counts.failed && onRetryFailed && !progress.sending && !progress.queued ? (
            <Button size="sm" onClick={() => onRetryFailed(run)}>
              Send again to {counts.failed} failed
            </Button>
          ) : null}
        </div>
        {exportError ? (
          <p role="alert" className="text-body text-destructive-text">
            {exportError}
          </p>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {filters.map(([key, labelText]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => onFilter(key)}
            className={cn(
              "inline-flex h-11 cursor-pointer items-center gap-2 rounded-pill border px-4 font-display text-body font-semibold outline-none focus-visible:shadow-focus",
              filter === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground",
            )}
          >
            {labelText} <span className="font-mono">{counts[key]}</span>
          </button>
        ))}
      </div>

      <section aria-label="People" className="overflow-hidden rounded-2xl border border-border bg-card">
        {shown.length === 0 ? <p className="px-4 py-8 text-center text-body-lg text-muted-foreground">No one here.</p> : null}
        {shown.map((item) => {
          const v = itemStatusView(item.status);
          return (
            <button
              key={item.rowIndex}
              type="button"
              onClick={() => onOpen(item)}
              className="flex min-h-16 w-full cursor-pointer items-center gap-3 border-b border-border px-4 py-2.5 text-left outline-none last:border-b-0 hover:bg-muted focus-visible:shadow-focus"
            >
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-accent font-display text-dense font-bold text-accent-foreground">
                {initials(item.recipientName || "")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-title font-bold leading-snug">{item.recipientName || item.recipientLabel}</span>
                <span className="block truncate text-body text-muted-foreground">
                  <span className="font-mono">{item.recipientLabel}</span>
                  {item.status === "failed" ? ` · ${explainItemFailure(item)}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <Amount value={item.amount} currency={item.currency} size="sm" />
                <Badge tone={v.tone}>{v.label}</Badge>
              </span>
            </button>
          );
        })}
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-dense text-muted-foreground">{label}</span>
      <span className="font-mono text-lead font-medium">{value}</span>
    </div>
  );
}

function ReceiptDialog({ run, item, source }: { run: Run; item: RunItem; source: FundingSource }) {
  const [busy, setBusy] = React.useState<"share" | "download" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const v = itemStatusView(item.status);
  const paid = item.status === "completed";

  const fetchReceipt = async () => {
    if (item.id === null) throw new Error("This receipt isn’t ready yet.");
    const { blob, filename } = await sendToManyApi.receipt(source.entityId, source.accountId, run.id, item.id);
    return { blob, filename: filename || `mboka-receipt-${item.receiptNo || item.id}.pdf` };
  };

  const act = async (kind: "share" | "download") => {
    setBusy(kind);
    setError(null);
    try {
      const { blob, filename } = await fetchReceipt();
      if (kind === "share") await shareOrSave(blob, filename, `Payment to ${item.recipientName || item.recipientLabel}`);
      else saveBlob(blob, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The receipt didn’t download. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <DialogContent
      title={item.recipientName || item.recipientLabel}
      description={item.receiptNo ? `Receipt ${item.receiptNo}` : "Payout details"}
      size="sm"
      footer={
        paid ? (
          <div className="flex w-full gap-2">
            <Button variant="secondary" block loading={busy === "share"} disabled={busy !== null} onClick={() => act("share")}>
              Share
            </Button>
            <Button block loading={busy === "download"} disabled={busy !== null} onClick={() => act("download")}>
              Download receipt
            </Button>
          </div>
        ) : undefined
      }
    >
      <div data-slot="payout-receipt" className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-accent px-4 py-5 text-center">
          <Badge tone={v.tone}>{v.label}</Badge>
          <Amount value={item.amount} currency={item.currency} size="lg" />
          {item.debitAmount ? (
            <span className="text-body text-muted-foreground">
              You paid <Amount value={item.debitAmount} currency={item.debitCurrency || run.sourceCurrency || ""} size="sm" />
            </span>
          ) : null}
        </div>
        <dl className="divide-y divide-border">
          <Line label="To">
            <span className="font-mono">{item.recipientLabel}</span>
          </Line>
          {item.countryCode ? <Line label="Country">{item.countryCode}</Line> : null}
          {item.rate ? (
            <Line label="Rate">
              <span className="font-mono">
                1 {run.sourceCurrency} = {item.rate} {item.currency}
              </span>
            </Line>
          ) : null}
          {item.reference ? <Line label="Reference">{item.reference}</Line> : null}
          {item.txHash ? (
            <Line label="Transaction">
              <span className="break-all font-mono text-dense">{item.txHash}</span>
            </Line>
          ) : null}
          <Line label="Paid at">{when(item.completedAt)}</Line>
          <Line label="Payment">{run.label || `#${run.id}`}</Line>
        </dl>
        {item.status === "failed" ? (
          <p role="status" className="rounded-xl bg-destructive-tint px-4 py-3 text-body text-destructive-text">
            {explainItemFailure(item)}
          </p>
        ) : null}
        {!paid && item.status !== "failed" ? (
          <p className="text-body text-muted-foreground">The receipt is ready once this payout is paid.</p>
        ) : null}
        {error ? (
          <p role="alert" className="text-body text-destructive-text">
            {error}
          </p>
        ) : null}
      </div>
    </DialogContent>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-10 items-start justify-between gap-4 py-2 text-body-lg">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-foreground">{children}</dd>
    </div>
  );
}
