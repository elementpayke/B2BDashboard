"use client";

import * as React from "react";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  billingErrorKind,
  dateLabel,
  feeDayOfMonth,
  lineStatusView,
  periodLabel,
  periodStatusView,
  type AccountFeeBilling,
  type AccountFeeHistoryLine,
  type AccountFeeLine,
  type AccountFeePeriod,
  type CurrencyTotal,
} from "@/lib/services/accountFees";
import { useAccountFees } from "./useAccountFees";

export type AccountFeesViewProps =
  | { status: "loading" }
  | { status: "error"; error: unknown; onRetry?: () => void }
  | { status: "ready"; data: AccountFeeBilling };

/** Screen entry rendered by the dashboard shell (Workspace → Account fees). */
export default function AccountFeesScreen() {
  const query = useAccountFees();
  if (query.isPending) return <AccountFeesView status="loading" />;
  if (query.isError) return <AccountFeesView status="error" error={query.error} onRetry={() => void query.refetch()} />;
  return <AccountFeesView status="ready" data={query.data} />;
}

function explainer(data: AccountFeeBilling | null): string {
  const day = data ? feeDayOfMonth(data) : null;
  const when = day ? `on the ${day} of the next month` : "early the next month";
  return `Each currency account has a monthly fee. It's taken from that account ${when}. No subscription.`;
}

export function AccountFeesView(props: AccountFeesViewProps) {
  const data = props.status === "ready" ? props.data : null;
  return (
    <div data-slot="account-fees-screen" className="flex flex-col gap-5">
      <PageHeader title="Account fees" description={explainer(data)} />
      {props.status === "loading" ? <Loading /> : null}
      {props.status === "error" ? <ErrorState error={props.error} onRetry={props.onRetry} /> : null}
      {data ? <Ready data={data} /> : null}
    </div>
  );
}

function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading account fees" className="flex flex-col gap-5">
      <Card>
        <CardBody className="flex flex-col gap-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardBody>
      </Card>
      <Card>
        <CardBody className="flex flex-col gap-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-12 w-full" />
        </CardBody>
      </Card>
    </div>
  );
}

function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const kind = billingErrorKind(error);
  if (kind === "not_set_up") {
    return (
      <Card>
        <EmptyState
          title="No account fees yet"
          description="Account fees aren't set up for your business yet. They start once you have a currency account."
        />
      </Card>
    );
  }
  if (kind === "forbidden") {
    return (
      <Card>
        <EmptyState
          tone="error"
          title="You can't view account fees"
          description="Account fees are only shown to business members who can see money. Ask an account owner for access."
        />
      </Card>
    );
  }
  return (
    <Card>
      <EmptyState
        tone="error"
        title="Couldn't load account fees"
        description="We couldn't reach the billing service just now. Nothing has changed with your fees. Try again in a moment."
        action={onRetry ? <Button variant="secondary" onClick={onRetry}>Try again</Button> : undefined}
      />
    </Card>
  );
}

function Ready({ data }: { data: AccountFeeBilling }) {
  const empty = data.current.lines.length === 0 && data.history.length === 0;
  return (
    <>
      {data.pastDue ? <PastDueBanner dueOn={data.dueOn} /> : null}
      {data.billed ? (
        <ModeNotice mode={data.billingMode} />
      ) : (
        <div role="status" className="rounded-xl border border-border bg-info-tint px-4 py-3 text-body leading-body text-foreground">
          Account fees aren&rsquo;t being charged for your business yet.
        </div>
      )}
      {!data.billed ? (
        // No estimate when nothing is billed: a zero bill would read as "free".
        data.history.length > 0 ? <History history={data.history} /> : null
      ) : empty ? (
        <Card>
          <EmptyState
            title="No account fees yet"
            description="Fees show here once you have a currency account."
          />
        </Card>
      ) : (
        <>
          <ThisMonth current={data.current} />
          <History history={data.history} />
        </>
      )}
    </>
  );
}

function PastDueBanner({ dueOn }: { dueOn: string | null }) {
  const next = dateLabel(dueOn);
  return (
    <div role="alert" className="flex flex-col gap-1 rounded-xl border border-destructive bg-destructive-tint px-4 py-3 text-destructive-text">
      <p className="font-display text-lead font-bold">An account fee is past due</p>
      <p className="text-body leading-body">
        Opening new accounts and new cards is paused until it&rsquo;s paid. Sending, receiving and withdrawing still work.
        Add money to the account so the fee can be taken{next ? `. We'll try again on ${next}.` : "."}
      </p>
    </div>
  );
}

function ModeNotice({ mode }: { mode: AccountFeeBilling["billingMode"] }) {
  if (mode === "live") return null;
  return (
    <div role="status" className="rounded-xl border border-border bg-info-tint px-4 py-3 text-body leading-body text-foreground">
      {mode === "dry_run"
        ? "These bills are previews. Nothing is charged yet."
        : "Account fees aren't being charged yet. The amounts below show what they would be."}
    </div>
  );
}

function Totals({ totals, label }: { totals: CurrencyTotal[]; label: string }) {
  if (totals.length === 0) return <span className="text-body text-muted-foreground">—</span>;
  return (
    <div aria-label={label} className="flex flex-wrap justify-end gap-x-4 gap-y-1">
      {totals.map((t) => (
        <Amount key={t.currency} value={t.amount} currency={t.currency} size="sm" />
      ))}
    </div>
  );
}

function days(line: AccountFeeLine): string {
  return line.daysBillable === line.daysInPeriod
    ? `Whole month (${line.daysInPeriod} days)`
    : `${line.daysBillable} of ${line.daysInPeriod} days`;
}

function LineRow({ line, history }: { line: AccountFeeLine; history?: AccountFeeHistoryLine }) {
  const view = history ? lineStatusView(history.status, history.statusLabel) : null;
  return (
    <li className="flex flex-col gap-2 py-3 desktop:flex-row desktop:items-center desktop:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium text-body text-foreground">
          {line.accountName} <span className="text-muted-foreground">· {line.currency}</span>
        </p>
        <p className="text-caption text-muted-foreground">
          <Amount value={line.monthlyFee} currency={line.currency} size="sm" className="text-muted-foreground" /> a month · {days(line)}
        </p>
      </div>
      <div className="flex items-center gap-3 desktop:justify-end">
        {view ? <Badge tone={view.tone}>{view.label}</Badge> : null}
        <Amount value={line.amount} currency={line.currency} size="sm" />
      </div>
    </li>
  );
}

function ThisMonth({ current }: { current: AccountFeeBilling["current"] }) {
  return (
    <Card aria-labelledby="account-fees-current">
      <CardHeader
        title={<span id="account-fees-current">This month so far</span>}
        description={`${periodLabel(current.period)} · running estimate, prorated by the days each account was open.`}
      />
      <CardBody className="pt-2">
        {current.lines.length === 0 ? (
          <p className="text-body text-muted-foreground">No accounts are being billed this month.</p>
        ) : (
          <ul className="divide-y divide-border">
            {current.lines.map((line, i) => (
              <LineRow key={`${line.accountId ?? line.currency}-${i}`} line={line} />
            ))}
          </ul>
        )}
        <div className="mt-2 flex items-start justify-between gap-3 border-t border-border pt-3">
          <span className="font-display text-body font-bold text-foreground">Total so far</span>
          <Totals totals={current.totals} label="Total so far by currency" />
        </div>
      </CardBody>
    </Card>
  );
}

function History({ history }: { history: AccountFeePeriod[] }) {
  const [open, setOpen] = React.useState<ReadonlySet<string>>(() => new Set());
  const toggle = (p: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  return (
    <Card aria-labelledby="account-fees-history">
      <CardHeader title={<span id="account-fees-history">Past months</span>} />
      <CardBody className="pt-2">
        {history.length === 0 ? (
          <p className="text-body text-muted-foreground">No past bills yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {history.map((h) => {
              const view = periodStatusView(h.status);
              const expanded = open.has(h.period);
              const panelId = `account-fees-${h.period}`;
              const due = dateLabel(h.dueOn);
              return (
                <li key={h.period} className="py-2">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => toggle(h.period)}
                    className="flex min-h-11 w-full flex-col gap-2 rounded-md text-left focus-visible:shadow-focus desktop:flex-row desktop:items-center desktop:justify-between"
                  >
                    <span className="flex items-center gap-3">
                      <span aria-hidden className="w-3 text-muted-foreground">{expanded ? "▾" : "▸"}</span>
                      <span className="font-medium text-body text-foreground">{periodLabel(h.period)}</span>
                      <Badge tone={view.tone}>{view.label}</Badge>
                    </span>
                    <span className="flex flex-col items-end gap-0.5">
                      <Totals totals={h.totals} label={`${periodLabel(h.period)} total by currency`} />
                      {due ? <span className="text-caption text-muted-foreground">Due {due}</span> : null}
                    </span>
                  </button>
                  {expanded ? (
                    <ul id={panelId} className="ml-6 divide-y divide-border">
                      {h.lines.length === 0 ? (
                        <li className="py-3 text-body text-muted-foreground">No accounts were billed this month.</li>
                      ) : (
                        h.lines.map((line, i) => (
                          <LineRow key={`${line.accountId ?? line.currency}-${i}`} line={line} history={line} />
                        ))
                      )}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
