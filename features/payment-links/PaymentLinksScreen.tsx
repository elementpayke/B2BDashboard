"use client";

import { useState } from "react";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  LINK_FILTERS,
  isLinkReceivingAccount,
  isOpenAmount,
  linkStatusView,
  type LinkAccount,
  type LinkFilter,
  type PaymentLink,
} from "@/lib/services/paymentLinks";
import AccountMark from "./AccountMark";
import { CopyLinkButton } from "./CopyLinkButton";
import CreatePaymentLinkDialog from "./CreatePaymentLinkDialog";
import PaymentLinkDetail from "./PaymentLinkDetail";
import { useLinks } from "./usePaymentLinks";

export default function PaymentLinksScreen({
  accounts,
  accountsStatus = "ready",
  onRetryAccounts,
}: {
  /** Every owned account (`linkAccountChoices`); only ready accounts with a live rail can receive. */
  accounts: LinkAccount[];
  /** Whether `accounts` is known yet; "error" never falls through to "no account yet". */
  accountsStatus?: "loading" | "error" | "ready";
  onRetryAccounts?: () => void;
}) {
  const eligible = accounts.filter(isLinkReceivingAccount);
  const entityId = eligible[0]?.entityId ?? accounts[0]?.entityId ?? null;
  const entityAccounts = accounts.filter((a) => a.entityId === entityId);
  const links = useLinks(entityId);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<LinkFilter>("all");

  const canCreate = eligible.some((a) => a.entityId === entityId);
  const hasLinks = accountsStatus === "ready" && canCreate && links.isSuccess && links.data.length > 0;
  const shown = hasLinks ? links.data.filter((l) => filter === "all" || l.status === filter) : [];

  // The dashboard header already titles this page, so the screen starts with its controls.
  return (
    <div data-slot="payment-links" className="flex flex-col gap-5">
      {hasLinks ? (
        <div className="flex flex-col items-start gap-3 desktop:flex-row-reverse desktop:items-center desktop:justify-between">
          <Button onClick={() => setCreating(true)}>New link</Button>
          <div role="group" aria-label="Filter links" className="flex max-w-full gap-1.5 overflow-x-auto pb-0.5">
            {LINK_FILTERS.map((f) => (
              <Button
                key={f.value}
                size="sm"
                variant="secondary"
                aria-pressed={filter === f.value}
                className={filter === f.value ? "min-h-11 border-primary bg-accent text-accent-foreground" : "min-h-11"}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {accountsStatus === "loading" ? (
        <ListSkeleton />
      ) : accountsStatus === "error" ? (
        <EmptyState
          tone="error"
          title="We couldn’t load your accounts"
          description="Payment links need a ready account that can receive money. Try again in a moment."
          action={onRetryAccounts ? <Button variant="secondary" onClick={onRetryAccounts}>Try again</Button> : undefined}
        />
      ) : !canCreate ? (
        <EmptyState
          title="No account can receive payments yet"
          description="Payment links pay into one of your accounts. You can create a link as soon as one is ready."
        />
      ) : links.isPending ? (
        <ListSkeleton />
      ) : links.isError ? (
        <EmptyState
          tone="error"
          title="We couldn’t load your payment links"
          description={links.error.message}
          action={<Button variant="secondary" onClick={() => links.refetch()}>Try again</Button>}
        />
      ) : links.data.length === 0 ? (
        <EmptyState
          title="No payment links yet"
          description="Create a link, send it to a customer, and the money lands in the account you pick."
          action={<Button onClick={() => setCreating(true)}>Create your first link</Button>}
        />
      ) : shown.length === 0 ? (
        <EmptyState title={`No ${filter} links`} description="Links show here when they match this filter." />
      ) : (
        <section aria-label="Payment links" className="overflow-hidden rounded-2xl border border-border bg-card">
          <div
            aria-hidden
            className="hidden border-b border-border px-5 py-2.5 text-label font-bold uppercase tracking-label text-subtle-foreground desktop:grid desktop:grid-cols-12 desktop:gap-3"
          >
            <span className="col-span-4">Link</span>
            <span className="col-span-2">Amount</span>
            <span className="col-span-2">Paid into</span>
            <span className="col-span-2">Collected</span>
            <span className="col-span-2">Status</span>
          </div>
          {shown.map((link) => (
            <LinkRow
              key={link.id}
              link={link}
              account={entityAccounts.find((a) => a.accountId === link.account_id) ?? null}
              onOpen={() => setOpenId(link.id)}
            />
          ))}
        </section>
      )}

      <CreatePaymentLinkDialog open={creating} onOpenChange={setCreating} accounts={entityAccounts} onView={setOpenId} />
      {entityId ? (
        <PaymentLinkDetail
          key={openId ?? ""}
          entityId={entityId}
          linkId={openId}
          accounts={entityAccounts}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-border bg-card"
      aria-busy="true"
      aria-label="Loading payment links"
    >
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex min-h-18 items-center gap-3 border-b border-border px-5 py-3 last:border-b-0">
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2 rounded-sm" />
            <Skeleton className="h-3 w-1/3 rounded-sm" />
          </span>
          <Skeleton className="h-5 w-24 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

/** Never `0.00` for a link whose customer picks the amount. */
export function LinkAmount({ link, size = "sm" }: { link: PaymentLink; size?: "sm" | "lg" | "hero" }) {
  if (isOpenAmount(link)) return <span className="text-body text-muted-foreground">Customer chooses</span>;
  return <Amount value={link.amount} currency={link.currency} size={size} />;
}

function LinkRow({ link, account, onOpen }: { link: PaymentLink; account: LinkAccount | null; onOpen: () => void }) {
  const status = linkStatusView(link.status);
  const collected = Number(link.paid_total) > 0;
  return (
    <div className="flex min-h-18 items-center gap-3 border-b border-border px-5 py-3 last:border-b-0 hover:bg-muted desktop:grid desktop:grid-cols-12">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-start justify-center text-left outline-none focus-visible:shadow-focus desktop:col-span-4"
      >
        <span className="block w-full truncate text-title font-bold">{link.title}</span>
        <span className="block w-full truncate text-body text-muted-foreground">
          {link.paid_count === 0 ? "Not paid yet" : `${link.paid_count} paid`}
          {link.kind === "reusable" ? " · Many payments" : ""}
        </span>
      </button>
      <span className="flex shrink-0 flex-col items-end gap-1 desktop:col-span-2 desktop:items-start">
        <LinkAmount link={link} />
        <span className="desktop:hidden">
          <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      </span>
      <span className="hidden min-w-0 items-center gap-2 text-body-lg desktop:col-span-2 desktop:flex">
        {account ? (
          <>
            <AccountMark account={account} />
            <span className="truncate">{account.label}</span>
          </>
        ) : (
          <span className="text-muted-foreground">{link.currency} account</span>
        )}
      </span>
      <span className="hidden desktop:col-span-2 desktop:block">
        {collected ? <Amount value={link.paid_total} currency={link.currency} size="sm" /> : <span className="text-body text-muted-foreground">Nothing yet</span>}
      </span>
      <span className="hidden items-center justify-between gap-2 desktop:col-span-2 desktop:flex">
        <Badge tone={status.tone}>{status.label}</Badge>
        {link.status === "active" ? <CopyLinkButton url={link.url} label="Copy" variant="ghost" size="sm" className="min-h-11" /> : null}
      </span>
    </div>
  );
}
