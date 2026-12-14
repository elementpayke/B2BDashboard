"use client";

import * as React from "react";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { useSendCatalog } from "@/lib/hooks/useSendCatalog";
import type { FinancialAccount } from "@/lib/services/entities";
import type { MixedPayoutBatch, MixedPayoutPreview } from "@/lib/services/payoutBatches";
import {
  checkRun,
  detectRow,
  emptyRunRow,
  isBlankRunRow,
  parseRunTable,
  RUN_MAX_ROWS,
  RUN_WALLET_CHAINS,
  sampleRunCsv,
  toBatchRows,
  type RunCheck,
  type RunField,
  type RunIssue,
  type RunMethod,
  type RunRow,
  type RunRowCheck,
  type RunWalletChain,
} from "@/lib/services/payoutRuns";
import { cn } from "@/lib/utils";
import { CellInput, CellSelect, downloadTextFile, FilterChip, PanelRow } from "./parts";
import { clearRunDraft, saveRunDraft } from "./runDraft";
import { useSubmitRun } from "./usePayoutRuns";

const PAGE_SIZE = 50;

type Filter = "all" | "fix" | "check";

export type RunBuilderProps = {
  sourceAccounts: FinancialAccount[];
  /** Business id: scopes the tab-local draft. */
  scopeId?: string | number | null;
  initialName?: string;
  initialRows?: RunRow[];
  initialSourceAccountId?: string;
  onCancel: () => void;
  /** Called after Mboka accepts the run. */
  onSubmitted: (batch: MixedPayoutBatch, account: FinancialAccount) => void;
};

function accountLabel(a: FinancialAccount): string {
  return `${a.currency} · ${a.network}`;
}

function defaultRunName(): string {
  return `Payout run ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
}

function issuesFor(check: RunRowCheck | undefined, field: RunField): RunIssue[] {
  return check ? check.issues.filter((i) => i.field === field) : [];
}

/** Row status pill: what the user must do, not a colour. */
function RowState({ check }: { check: RunRowCheck | undefined }) {
  if (!check) return <span className="text-caption text-subtle-foreground">Empty</span>;
  if (!check.ready) return <Badge tone="danger">Fix</Badge>;
  if (check.issues.length) return <Badge tone="warning">Check</Badge>;
  return <Badge tone="success">Ready</Badge>;
}

export default function RunBuilder({
  sourceAccounts,
  scopeId,
  initialName,
  initialRows,
  initialSourceAccountId,
  onCancel,
  onSubmitted,
}: RunBuilderProps) {
  const [name, setName] = React.useState(initialName || defaultRunName());
  const [sourceId, setSourceId] = React.useState(initialSourceAccountId || sourceAccounts[0]?.id || "");
  const [rows, setRows] = React.useState<RunRow[]>(() =>
    initialRows?.length ? initialRows : [emptyRunRow(), emptyRunRow(), emptyRunRow()],
  );
  const [filter, setFilter] = React.useState<Filter>("all");
  const [page, setPage] = React.useState(0);
  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const account = sourceAccounts.find((a) => a.id === sourceId) ?? null;
  const catalogQuery = useSendCatalog();
  const catalog = catalogQuery.data ?? null;
  const check = React.useMemo(() => checkRun(rows, catalog), [rows, catalog]);
  const checkById = React.useMemo(() => new Map(check.rows.map((c) => [c.row.id, c])), [check]);

  // Keep the draft in this tab so a refresh or a closed modal doesn't lose work.
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      if (rows.some((r) => !isBlankRunRow(r))) saveRunDraft(scopeId, { name, sourceAccountId: sourceId, rows });
    }, 400);
    return () => window.clearTimeout(t);
  }, [rows, name, sourceId, scopeId]);

  const visible = React.useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((r) => {
      const c = checkById.get(r.id);
      if (!c) return false;
      return filter === "fix" ? !c.ready : c.ready && c.issues.length > 0;
    });
  }, [rows, filter, checkById]);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const updateRow = (id: string, patch: Partial<RunRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? detectRow({ ...r, ...patch }) : r)));
  };
  const removeRow = (id: string) => setRows((prev) => prev.filter((r) => r.id !== id));
  const addRows = (incoming: RunRow[], source: string, ignored: string[] = []) => {
    if (!incoming.length) {
      setNotice(`No payouts found in ${source}.`);
      return;
    }
    setRows((prev) => [...prev.filter((r) => !isBlankRunRow(r)), ...incoming]);
    setFilter("all");
    setPage(0);
    const parts = [`Added ${incoming.length} ${incoming.length === 1 ? "payout" : "payouts"} from ${source}.`];
    if (ignored.length) parts.push(`Ignored columns: ${ignored.join(", ")}.`);
    setNotice(parts.join(" "));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setNotice("Excel files can't be read here yet. Copy the rows and use Paste, or save the sheet as CSV.");
      return;
    }
    const text = await file.text();
    const parsed = parseRunTable(text);
    addRows(parsed.rows, file.name, parsed.ignoredColumns);
  };

  const blockedCount = check.blockers;
  const canReview = check.ready > 0 && Boolean(account);

  if (!sourceAccounts.length) {
    return (
      <Card data-slot="run-builder">
        <EmptyState
          title="Open a USDC balance first"
          description="Payout runs are paid from a ready USDC (Stellar) balance. Open one under Accounts, then come back."
          action={<Button variant="secondary" onClick={onCancel}>Back to runs</Button>}
        />
      </Card>
    );
  }

  return (
    <div data-slot="run-builder" className="flex flex-col gap-4 pb-28">
      <header className="flex flex-col gap-3 desktop:flex-row desktop:items-end desktop:justify-between">
        <div className="flex min-w-0 flex-col gap-3 desktop:flex-row desktop:items-end">
          <Field label="Run name" className="desktop:w-80">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </Field>
          <Field label="Pay from" className="desktop:w-64">
            {(p) => (
              <CellSelect {...p} className="h-12" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                {sourceAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {accountLabel(a)}
                  </option>
                ))}
              </CellSelect>
            )}
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,.xlsx,.xls"
            className="sr-only"
            aria-label="Upload a CSV file"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            Upload file
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setPasteOpen(true)}>
            Paste rows
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setRows((prev) => [...prev, emptyRunRow()])}>
            Add row
          </Button>
          <Button
            variant="link"
            onClick={() => downloadTextFile(sampleRunCsv(), "mboka-payout-run-sample.csv")}
          >
            Sample file
          </Button>
        </div>
      </header>

      {notice ? (
        <p role="status" className="rounded-xl bg-info-tint px-4 py-3 text-body text-foreground">
          {notice}
        </p>
      ) : null}

      <CostPanel check={check} account={account} />

      <div className="flex flex-col gap-4">
        <Card className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
            <FilterChip active={filter === "all"} count={check.rows.length} onClick={() => { setFilter("all"); setPage(0); }}>
              All
            </FilterChip>
            <FilterChip active={filter === "fix"} count={check.blockers} onClick={() => { setFilter("fix"); setPage(0); }}>
              Needs fixing
            </FilterChip>
            <FilterChip active={filter === "check"} count={check.warnings} onClick={() => { setFilter("check"); setPage(0); }}>
              To check
            </FilterChip>
          </div>
          <RunGrid
            rows={pageRows}
            offset={safePage * PAGE_SIZE}
            checkById={checkById}
            onChange={updateRow}
            onRemove={removeRow}
            emptyLabel={filter === "all" ? "No rows yet. Upload a file, paste rows or add one." : "Nothing here."}
          />
          {pageCount > 1 ? (
            <nav aria-label="Rows pages" className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
              <Button variant="ghost" size="sm" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                Previous
              </Button>
              <span className="text-body text-muted-foreground">
                Page {safePage + 1} of {pageCount}
              </span>
              <Button variant="ghost" size="sm" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                Next
              </Button>
            </nav>
          ) : null}
        </Card>
      </div>

      <PreflightBar
        check={check}
        canReview={canReview}
        onFilter={(f) => {
          setFilter(f);
          setPage(0);
        }}
        onCancel={onCancel}
        onReview={() => setReviewOpen(true)}
      />

      <PasteDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        onPaste={(text) => {
          const parsed = parseRunTable(text);
          addRows(parsed.rows, "your paste", parsed.ignoredColumns);
          setPasteOpen(false);
        }}
      />

      {reviewOpen && account ? (
        <ReviewDialog
          check={check}
          account={account}
          catalog={catalog}
          runName={name}
          blockedCount={blockedCount}
          onClose={() => setReviewOpen(false)}
          onSubmitted={(batch, leftOut) => {
            setReviewOpen(false);
            if (leftOut.length) {
              saveRunDraft(scopeId, { name: `${name} (to fix)`, sourceAccountId: sourceId, rows: leftOut });
            } else {
              clearRunDraft(scopeId);
            }
            onSubmitted(batch, account);
          }}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------

function RunGrid({
  rows,
  offset,
  checkById,
  onChange,
  onRemove,
  emptyLabel,
}: {
  rows: RunRow[];
  offset: number;
  checkById: Map<string, RunRowCheck>;
  onChange: (id: string, patch: Partial<RunRow>) => void;
  onRemove: (id: string) => void;
  emptyLabel: string;
}) {
  if (!rows.length) {
    return <p className="px-4 py-10 text-center text-body-lg text-muted-foreground">{emptyLabel}</p>;
  }
  return (
    <div className="overflow-x-auto px-2 pb-2">
      <table className="w-max min-w-full border-separate border-spacing-x-1 border-spacing-y-0 text-left" aria-label="Payouts in this run">
        <thead>
          <tr className="text-label font-bold uppercase tracking-label text-subtle-foreground">
            <th scope="col" className="px-1 py-3">#</th>
            <th scope="col" className="px-1 py-3">Status</th>
            <th scope="col" className="px-1 py-3">Recipient</th>
            <th scope="col" className="px-1 py-3">Wallet, phone or account</th>
            <th scope="col" className="px-1 py-3">Method</th>
            <th scope="col" className="px-1 py-3">Country</th>
            <th scope="col" className="px-1 py-3">Network or chain</th>
            <th scope="col" className="px-1 py-3">Amount</th>
            <th scope="col" className="px-1 py-3">Currency</th>
            <th scope="col" className="px-1 py-3">Reference</th>
            <th scope="col" className="px-1 py-3"><span className="sr-only">Remove</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <GridRow
              key={row.id}
              row={row}
              n={offset + i + 1}
              check={checkById.get(row.id)}
              onChange={onChange}
              onRemove={onRemove}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const GridRow = React.memo(function GridRow({
  row,
  n,
  check,
  onChange,
  onRemove,
}: {
  row: RunRow;
  n: number;
  check: RunRowCheck | undefined;
  onChange: (id: string, patch: Partial<RunRow>) => void;
  onRemove: (id: string) => void;
}) {
  const bad = (f: RunField) => issuesFor(check, f).some((i) => i.level === "blocker");
  const label = (what: string) => `Row ${n} ${what}`;
  const set = (patch: Partial<RunRow>) => onChange(row.id, patch);
  const issues = check?.issues ?? [];
  const isWallet = row.method === "wallet";

  return (
    <>
      <tr className="align-middle">
        <td className="px-1 pt-2 font-mono text-caption text-subtle-foreground tabular-nums">{n}</td>
        <td className="px-1 pt-2"><RowState check={check} /></td>
        <td className="w-40 px-1 pt-2">
          <CellInput className="min-w-36" aria-label={label("recipient name")} value={row.recipient_name} invalid={bad("recipient_name")} onChange={(e) => set({ recipient_name: e.target.value })} placeholder="Full name" />
        </td>
        <td className="w-56 px-1 pt-2">
          <CellInput className="min-w-52" aria-label={label("wallet, phone or account")} mono value={row.destination} invalid={bad("destination")} onChange={(e) => set({ destination: e.target.value })} placeholder="+2547… or G… or 0x…" />
        </td>
        <td className="w-36 px-1 pt-2">
          <CellSelect
            aria-label={label("method")}
            className="min-w-36"
            value={row.method ?? ""}
            invalid={bad("method")}
            onChange={(e) => set({ method: (e.target.value || null) as RunMethod | null, method_locked: Boolean(e.target.value) })}
          >
            <option value="">Detect</option>
            <option value="wallet">Wallet</option>
            <option value="mobile_money">Mobile money</option>
            <option value="bank">Bank</option>
          </CellSelect>
        </td>
        <td className="w-20 px-1 pt-2">
          <CellInput className="min-w-16" aria-label={label("country")} value={row.country} disabled={isWallet} invalid={bad("country")} maxLength={2} onChange={(e) => set({ country: e.target.value.toUpperCase() })} placeholder={isWallet ? "—" : "KE"} />
        </td>
        <td className="w-40 px-1 pt-2">
          {isWallet ? (
            <CellSelect className="min-w-36" aria-label={label("chain")} value={row.chain ?? ""} invalid={bad("chain")} onChange={(e) => set({ chain: (e.target.value || null) as RunWalletChain | null })}>
              <option value="">Choose chain</option>
              {RUN_WALLET_CHAINS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </CellSelect>
          ) : (
            <CellInput className="min-w-36" aria-label={label("network or bank")} value={row.network} invalid={bad("network")} onChange={(e) => set({ network: e.target.value })} placeholder="M-Pesa, MTN…" />
          )}
        </td>
        <td className="w-32 px-1 pt-2">
          <CellInput className="min-w-28" aria-label={label("amount")} mono inputMode="decimal" value={row.amount} invalid={bad("amount")} onChange={(e) => set({ amount: e.target.value.replace(/[^\d.]/g, "") })} placeholder="0.00" />
        </td>
        <td className="w-24 px-1 pt-2">
          <CellInput className="min-w-20" aria-label={label("currency")} value={row.currency} invalid={bad("currency")} maxLength={5} onChange={(e) => set({ currency: e.target.value.toUpperCase() })} placeholder="KES" />
        </td>
        <td className="w-36 px-1 pt-2">
          <CellInput className="min-w-32" aria-label={label("reference")} value={row.reference} invalid={bad("reference")} maxLength={64} onChange={(e) => set({ reference: e.target.value })} placeholder="Your reference" />
        </td>
        <td className="px-1 pt-2">
          <Button variant="ghost" size="icon" aria-label={`Remove row ${n}`} onClick={() => onRemove(row.id)}>
            <span aria-hidden>×</span>
          </Button>
        </td>
      </tr>
      <tr>
        <td />
        <td colSpan={10} className="px-1 pb-2">
          {issues.length ? (
            <ul className="mt-1 flex flex-col gap-0.5" aria-label={`Row ${n} issues`}>
              {issues.map((issue, k) => (
                <li
                  key={k}
                  className={cn(
                    "text-caption",
                    issue.level === "blocker" ? "font-semibold text-destructive-text" : "text-warning-text",
                  )}
                >
                  {issue.level === "blocker" ? "Fix: " : "Check: "}
                  {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
        </td>
      </tr>
    </>
  );
});

// ---------------------------------------------------------------------------

function CostPanel({ check, account }: { check: RunCheck; account: FinancialAccount | null }) {
  const balance = account?.balance?.available ?? null;
  const allUsdc = check.totals.length > 0 && check.totals.every((t) => t.currency === "USDC");
  const usdcTotal = check.totals.find((t) => t.currency === "USDC")?.amount ?? 0;
  const funding =
    !allUsdc || balance === null
      ? null
      : Number(balance) >= usdcTotal
        ? "covered"
        : "short";

  return (
    <Card aria-label="Cost and funding">
      <CardBody className="grid gap-5 desktop:grid-cols-3">
        <div>
          <h2 className="font-display text-title font-bold text-foreground">Recipients get</h2>
          <dl className="mt-1">
            {check.totals.length ? (
              check.totals.map((t) => (
                <PanelRow key={t.currency} label={`${t.currency} · ${t.rows} ${t.rows === 1 ? "payout" : "payouts"}`}>
                  <Amount value={t.amount} currency={t.currency} size="sm" />
                </PanelRow>
              ))
            ) : (
              <PanelRow label="No amounts yet">
                <Amount value={null} currency="USDC" size="sm" />
              </PanelRow>
            )}
          </dl>
        </div>
        <div>
          <h2 className="font-display text-title font-bold text-foreground">Funding</h2>
          <dl className="mt-1">
            <PanelRow label="Pay from balance">
              <Amount value={balance} currency={account?.currency ?? "USDC"} size="sm" />
            </PanelRow>
            <PanelRow label="Rates and fees">
              <span className="text-body text-muted-foreground">At review</span>
            </PanelRow>
            {funding ? (
              <PanelRow label="Balance check">
                {funding === "covered" ? (
                  <Badge tone="success">Covered</Badge>
                ) : (
                  <Badge tone="danger">Short by {(usdcTotal - Number(balance)).toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC</Badge>
                )}
              </PanelRow>
            ) : (
              <p className="pt-1 text-caption text-subtle-foreground">
                Your balance is checked against the full cost, fees included, when you review.
              </p>
            )}
          </dl>
        </div>
        <div>
          <h2 className="font-display text-title font-bold text-foreground">Methods</h2>
          <dl className="mt-1">
            <PanelRow label="Wallet (USDC)">{check.byMethod.wallet}</PanelRow>
            <PanelRow label="Mobile money">{check.byMethod.mobile_money}</PanelRow>
            {check.byMethod.bank ? <PanelRow label="Bank">{check.byMethod.bank}</PanelRow> : null}
          </dl>
        </div>
      </CardBody>
    </Card>
  );
}

function PreflightBar({
  check,
  canReview,
  onFilter,
  onCancel,
  onReview,
}: {
  check: RunCheck;
  canReview: boolean;
  onFilter: (f: Filter) => void;
  onCancel: () => void;
  onReview: () => void;
}) {
  return (
    <div
      data-slot="preflight-bar"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card px-4 py-3 desktop:sticky desktop:rounded-2xl desktop:border"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-lg" aria-live="polite">
          <button type="button" className="min-h-11 cursor-pointer font-semibold text-destructive-text underline-offset-4 hover:underline" onClick={() => onFilter("fix")}>
            {check.blockers} to fix
          </button>
          <span aria-hidden className="text-subtle-foreground">·</span>
          <button type="button" className="min-h-11 cursor-pointer font-semibold text-warning-text underline-offset-4 hover:underline" onClick={() => onFilter("check")}>
            {check.warnings} to check
          </button>
          <span aria-hidden className="text-subtle-foreground">·</span>
          <span className="font-semibold text-foreground">{check.ready} ready</span>
          {check.rows.length > RUN_MAX_ROWS ? (
            <span className="text-caption text-muted-foreground">Up to {RUN_MAX_ROWS} per run for now</span>
          ) : null}
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onCancel}>Save and exit</Button>
          <Button onClick={onReview} disabled={!canReview}>
            Review {check.ready ? `${check.ready} ${check.ready === 1 ? "payout" : "payouts"}` : "payouts"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PasteDialog({
  open,
  onOpenChange,
  onPaste,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaste: (text: string) => void;
}) {
  const [text, setText] = React.useState("");
  const close = (next: boolean) => {
    if (!next) setText("");
    onOpenChange(next);
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        title="Paste rows"
        description="Copy rows from Excel or Google Sheets, header row included. We match the columns for you."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => close(false)}>Cancel</Button>
            <Button
              onClick={() => {
                onPaste(text);
                setText("");
              }}
              disabled={!text.trim()}
            >
              Add rows
            </Button>
          </>
        }
      >
        <Field label="Rows" hint="Name, phone or wallet, country, network, amount, currency and reference columns are recognised.">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            className="w-full rounded-md border border-input bg-input-background p-3 font-mono text-body text-foreground outline-none focus-visible:border-ring focus-visible:shadow-focus"
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

function ReviewDialog({
  check,
  account,
  catalog,
  runName,
  blockedCount,
  onClose,
  onSubmitted,
}: {
  check: RunCheck;
  account: FinancialAccount;
  catalog: Parameters<typeof toBatchRows>[1];
  runName: string;
  blockedCount: number;
  onClose: () => void;
  onSubmitted: (batch: MixedPayoutBatch, leftOut: RunRow[]) => void;
}) {
  const { preview, confirm } = useSubmitRun(account);
  const [acknowledged, setAcknowledged] = React.useState(false);
  const batchRows = React.useMemo(() => toBatchRows(check.rows, catalog), [check, catalog]);
  const leftOut = React.useMemo(() => check.rows.filter((c) => !c.ready).map((c) => c.row), [check]);
  const warnings = check.rows.filter((c) => c.ready && c.issues.length > 0).length;

  // Price the run once when the review opens.
  const started = React.useRef(false);
  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    preview.mutate(batchRows);
  }, [preview, batchRows]);

  const p: MixedPayoutPreview | undefined = preview.data;
  const serverErrors = p?.items.filter((i) => i.error) ?? [];
  const needsAck = blockedCount > 0 || warnings > 0;
  const busy = preview.isPending || confirm.isPending;

  return (
    <Dialog open onOpenChange={(o) => (!o && !confirm.isPending ? onClose() : undefined)}>
      <DialogContent
        title={`Review ${runName}`}
        description="Check the totals, then send. Each payout gets its own status you can follow."
        size="lg"
        hideClose={confirm.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={confirm.isPending}>Back to edit</Button>
            <Button
              onClick={() =>
                p?.preview_token &&
                confirm.mutate(p.preview_token, { onSuccess: (batch) => onSubmitted(batch, leftOut) })
              }
              loading={confirm.isPending}
              disabled={busy || !p?.preview_token || serverErrors.length > 0 || (needsAck && !acknowledged)}
            >
              Send {batchRows.length} {batchRows.length === 1 ? "payout" : "payouts"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <dl className="rounded-xl border border-border px-4 py-2">
            <PanelRow label="Pay from">{accountLabel(account)}</PanelRow>
            <PanelRow label="Payouts">{batchRows.length}</PanelRow>
            <PanelRow label="Wallet · Mobile money">
              {check.byMethod.wallet} · {check.byMethod.mobile_money}
            </PanelRow>
            {check.totals.map((t) => (
              <PanelRow key={t.currency} label={`Recipients get (${t.currency})`}>
                <Amount value={t.amount} currency={t.currency} size="sm" />
              </PanelRow>
            ))}
            <PanelRow label="Fees">
              {preview.isPending ? (
                <span className="text-body text-muted-foreground">Checking…</span>
              ) : (
                <Amount value={p?.total_fee ?? null} currency={p?.currency ?? account.currency} size="sm" />
              )}
            </PanelRow>
            <PanelRow label="Total from your balance" strong>
              {preview.isPending ? (
                <span className="text-body text-muted-foreground">Checking…</span>
              ) : (
                <Amount value={p?.total_debit ?? null} currency={p?.currency ?? account.currency} size="sm" />
              )}
            </PanelRow>
          </dl>
          {!preview.isPending && p && !p.total_debit ? (
            <p className="text-caption text-subtle-foreground">
              Mobile money rates and fees are fixed when each payout is sent. You’ll see them on the run.
            </p>
          ) : null}

          {preview.isError ? (
            <p role="alert" className="rounded-xl bg-destructive-tint px-4 py-3 text-body text-destructive-text">
              {preview.error.message}{" "}
              <Button variant="link" onClick={() => preview.mutate(batchRows)}>Try again</Button>
            </p>
          ) : null}
          {serverErrors.length ? (
            <div role="alert" className="rounded-xl bg-destructive-tint px-4 py-3 text-body text-destructive-text">
              <p className="font-semibold">Mboka couldn’t accept {serverErrors.length} {serverErrors.length === 1 ? "row" : "rows"}:</p>
              <ul className="mt-1 list-disc pl-5">
                {serverErrors.slice(0, 5).map((i) => (
                  <li key={i.row_index}>Row {i.row_index}: {i.error}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {confirm.isError ? (
            <p role="alert" className="rounded-xl bg-destructive-tint px-4 py-3 text-body text-destructive-text">
              {confirm.error.message} Retrying is safe: the run won’t be sent twice.
            </p>
          ) : null}

          {needsAck ? (
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-warning-tint px-4 py-3 text-body text-warning-text">
              <input
                type="checkbox"
                className="mt-1 size-4"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />
              <span>
                {blockedCount > 0
                  ? `${blockedCount} ${blockedCount === 1 ? "row needs" : "rows need"} fixing and will be left out. They stay as a draft you can send later. `
                  : ""}
                {warnings > 0 ? `${warnings} ${warnings === 1 ? "row has" : "rows have"} a note to check. ` : ""}
                I’ve checked these and want to continue.
              </span>
            </label>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
