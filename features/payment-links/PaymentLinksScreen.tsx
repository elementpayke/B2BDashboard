"use client";

import { useState } from "react";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { isLinkReceivingAccount, linkStatusView, type LinkAccount, type PaymentLink } from "@/lib/services/paymentLinks";
import { CopyLinkButton } from "./CopyLinkButton";
import CreatePaymentLinkDialog from "./CreatePaymentLinkDialog";
import PaymentLinkDetail from "./PaymentLinkDetail";
import { useLinks } from "./usePaymentLinks";

export default function PaymentLinksScreen({
  accounts,
  accountsStatus = "ready",
  onRetryAccounts,
}: {
  /** Every owned account (`linkAccountChoices`); only eligible CAD/EUR/GBP can receive. */
  accounts: LinkAccount[];
  /** Whether `accounts` is known yet; "error" never falls through to "open an account". */
  accountsStatus?: "loading" | "error" | "ready";
  onRetryAccounts?: () => void;
}) {
  const eligible = accounts.filter(isLinkReceivingAccount);
  const entityId = eligible[0]?.entityId ?? accounts[0]?.entityId ?? null;
  const entityAccounts = accounts.filter((a) => a.entityId === entityId);
  const links = useLinks(entityId);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const canCreate = eligible.some((a) => a.entityId === entityId);

  return (
    <div data-slot="payment-links" className="flex flex-col gap-5">
      <PageHeader
        title="Payment links"
        description="Share a link and get paid straight into your account, by bank transfer or Interac."
        actions={
          canCreate ? (
            <Button onClick={() => setCreating(true)}>New link</Button>
          ) : null
        }
      />

      {accountsStatus === "loading" ? (
        <ListSkeleton />
      ) : accountsStatus === "error" ? (
        <EmptyState
          tone="error"
          title="We couldn’t load your accounts"
          description="Payment links need your CAD, EUR or GBP account. Try again in a moment."
          action={onRetryAccounts ? <Button variant="secondary" onClick={onRetryAccounts}>Try again</Button> : undefined}
        />
      ) : !canCreate ? (
        <EmptyState
          title="Open a CAD, EUR or GBP account first"
          description="Payment links pay into one of these accounts. Customers in Canada pay by Interac; customers in the UK and Europe pay from their bank."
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
          description="Create a link for an invoice, a deposit or a product, then share it by email or chat."
          action={<Button variant="secondary" onClick={() => setCreating(true)}>Create your first link</Button>}
        />
      ) : (
        <section aria-label="Payment links" className="overflow-hidden rounded-2xl border border-border bg-card">
          {links.data.map((link) => (
            <LinkRow key={link.id} link={link} onOpen={() => setOpenId(link.id)} />
          ))}
        </section>
      )}

      <CreatePaymentLinkDialog open={creating} onOpenChange={setCreating} accounts={entityAccounts} />
      {entityId ? (
        <PaymentLinkDetail key={openId ?? ""} entityId={entityId} linkId={openId} onClose={() => setOpenId(null)} />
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

function LinkRow({ link, onOpen }: { link: PaymentLink; onOpen: () => void }) {
  const status = linkStatusView(link.status);
  return (
    <div className="flex min-h-18 items-center gap-3 border-b border-border px-5 py-3 last:border-b-0 hover:bg-muted">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-start text-left outline-none focus-visible:shadow-focus"
      >
        <span className="block w-full truncate text-title font-bold">{link.title}</span>
        <span className="block w-full truncate text-body text-muted-foreground">
          {link.paid_count === 0 ? "Not paid yet" : `${link.paid_count} paid`}
          {link.kind === "reusable" ? " · Many payments" : ""}
        </span>
      </button>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <Amount value={link.amount} currency={link.currency} size="sm" />
        <Badge tone={status.tone}>{status.label}</Badge>
      </span>
      {link.status === "active" ? (
        <CopyLinkButton url={link.url} label="Copy" variant="ghost" size="sm" className="hidden min-h-11 desktop:inline-flex" />
      ) : null}
    </div>
  );
}
