"use client";

import { PageHeader } from "@/components/patterns/PageHeader";
import { Amount } from "@/components/ui/Amount";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  billingErrorKind,
  periodLabel,
  type AccountFeeBilling,
  type AccountFeeLine,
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

// The fee is charged to each account by our banking partner, not by us, so
// the copy never says we take it or when.
export const ACCOUNT_FEES_EXPLAINER =
  "Each currency account has a monthly maintenance fee, charged to that account by our banking partner. No subscription.";

export function AccountFeesView(props: AccountFeesViewProps) {
  const data = props.status === "ready" ? props.data : null;
  return (
    <div data-slot="account-fees-screen" className="flex flex-col gap-5">
      <PageHeader title="Account fees" description={ACCOUNT_FEES_EXPLAINER} />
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
          description="Fees show here once you have a currency account."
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
        description="We couldn't load your account fees just now. Try again in a moment."
        action={onRetry ? <Button variant="secondary" onClick={onRetry}>Try again</Button> : undefined}
      />
    </Card>
  );
}

function Ready({ data }: { data: AccountFeeBilling }) {
  if (data.current.lines.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No account fees yet"
          description="Fees show here once you have a currency account."
        />
      </Card>
    );
  }
  return <ThisMonth current={data.current} />;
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

function LineRow({ line }: { line: AccountFeeLine }) {
  return (
    <li className="flex flex-col gap-2 py-3 desktop:flex-row desktop:items-center desktop:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium text-body text-foreground">
          {line.accountName} <span className="text-muted-foreground">· {line.currency}</span>
        </p>
        <p className="text-caption text-muted-foreground">Monthly maintenance fee</p>
      </div>
      <div className="flex items-center gap-3 desktop:justify-end">
        {/* The row is labelled as the monthly fee, so it shows that figure, never a prorated `amount`. */}
        <Amount value={line.monthlyFee} currency={line.currency} size="sm" />
      </div>
    </li>
  );
}

function ThisMonth({ current }: { current: AccountFeeBilling["current"] }) {
  return (
    <Card aria-labelledby="account-fees-current">
      <CardHeader
        title={<span id="account-fees-current">This month</span>}
        description={`${periodLabel(current.period)} · charged to each account by our banking partner.`}
      />
      <CardBody className="pt-2">
        <ul className="divide-y divide-border">
          {current.lines.map((line, i) => (
            <LineRow key={`${line.accountId ?? line.currency}-${i}`} line={line} />
          ))}
        </ul>
        <div className="mt-2 flex items-start justify-between gap-3 border-t border-border pt-3">
          <span className="font-display text-body font-bold text-foreground">Total this month</span>
          <Totals totals={current.totals} label="Total this month by currency" />
        </div>
      </CardBody>
    </Card>
  );
}
