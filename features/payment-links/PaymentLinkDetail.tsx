"use client";

import { DetailRow, Notice, SectionLabel } from "@/components/patterns/flow";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { countryName } from "@/lib/data/isoCountries";
import {
  COLLECT_COUNTRIES,
  isCollect,
  isOpenAmount,
  linkStatusView,
  methodLabel,
  payFromLabel,
  paymentStatusView,
  type LinkAccount,
  type PaymentLink,
  type PaymentLinkPayment,
} from "@/lib/services/paymentLinks";
import ShareBlock from "./ShareBlock";
import { useLink, useSetLinkStatus } from "./usePaymentLinks";

const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

const day = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null;

const names = (methods: string[], currency: string) => methods.map((m) => methodLabel(m, currency)).join(", ");

function statusNote(link: PaymentLink): string | null {
  // The spec snapshot predates "expired"; the backend sends it once expires_at passes.
  const status: string = link.status;
  if (status === "paid") return "Paid in full. This link is closed.";
  if (status === "paused") return "Customers can’t pay until you turn it back on.";
  if (status === "expired") {
    const on = day(link.expires_at);
    return `${on ? `Expired on ${on}.` : "This link has expired."} Create a new link to ask again.`;
  }
  return null;
}

export default function PaymentLinkDetail({
  entityId,
  linkId,
  accounts = [],
  onClose,
}: {
  entityId: string;
  linkId: string | null;
  /** To name the account the link pays into. */
  accounts?: LinkAccount[];
  onClose: () => void;
}) {
  const link = useLink(entityId, linkId);
  const setStatus = useSetLinkStatus(entityId);
  const data = link.data as (PaymentLink & { payments: PaymentLinkPayment[] }) | undefined;
  const status = data ? linkStatusView(data.status) : null;
  const account = data ? accounts.find((a) => a.accountId === data.account_id) : undefined;
  const note = data ? statusNote(data) : null;
  const otherPay = Object.entries(data?.pay_methods ?? {});

  return (
    <Dialog open={Boolean(linkId)} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent
        size="lg"
        title={data?.title ?? "Payment link"}
        description={
          data
            ? `${data.kind === "one_time" ? "One payment" : "Many payments"} · into ${account?.label ?? `your ${data.currency} account`}`
            : undefined
        }
        footer={
          data && (data.status === "active" || data.status === "paused") ? (
            <Button
              variant="secondary"
              loading={setStatus.isPending}
              onClick={() => setStatus.mutate({ linkId: data.id, status: data.status === "active" ? "paused" : "active" })}
            >
              {data.status === "active" ? "Pause link" : "Turn link back on"}
            </Button>
          ) : null
        }
      >
        {link.isPending ? (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading link">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : link.isError ? (
          <EmptyState
            tone="error"
            title="We couldn’t load this link"
            description={link.error.message}
            action={<Button variant="secondary" onClick={() => link.refetch()}>Try again</Button>}
          />
        ) : data && status ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {isOpenAmount(data) ? (
                  <>
                    <p className="font-display text-headline font-bold">Customer chooses</p>
                    <p className="text-body-lg text-muted-foreground">
                      {data.min_amount || data.max_amount ? (
                        <>
                          {data.min_amount ? <>From <Amount value={data.min_amount} currency={data.currency} size="sm" /> </> : null}
                          {data.max_amount ? <>up to <Amount value={data.max_amount} currency={data.currency} size="sm" /></> : null}
                        </>
                      ) : (
                        "Any amount"
                      )}
                    </p>
                  </>
                ) : (
                  <Amount value={data.amount} currency={data.currency} size="hero" />
                )}
                {data.description ? <p className="pt-1 text-body-lg text-muted-foreground">{data.description}</p> : null}
              </div>
              <Badge tone={status.tone}>{status.label}</Badge>
            </div>

            {note ? (
              <Notice tone="neutral" role="status">
                {note}
              </Notice>
            ) : null}
            {setStatus.isError ? <Notice tone="danger">{setStatus.error.message}</Notice> : null}

            <dl>
              <DetailRow label="Collected">
                {Number(data.paid_total) > 0 ? <Amount value={data.paid_total} currency={data.currency} /> : "Nothing yet"}
              </DetailRow>
              {data.methods.some((m) => !isCollect(m)) ? (
                <DetailRow label={`From ${payFromLabel(data.currency, countryName)} · ${data.currency}`}>
                  {names(data.methods.filter((m) => !isCollect(m)), data.currency)}
                </DetailRow>
              ) : null}
              {data.methods.some(isCollect) ? (
                <DetailRow label={`From ${COLLECT_COUNTRIES.length} African countries`}>
                  {names(data.methods.filter(isCollect), data.currency)}
                </DetailRow>
              ) : null}
              {otherPay.map(([currency, methods]) => (
                <DetailRow key={currency} label={`From ${payFromLabel(currency, countryName)} · ${currency}`}>
                  {names(methods, currency)}
                </DetailRow>
              ))}
              {data.allow_cross_currency && otherPay.length === 0 ? (
                <DetailRow label="Other currencies">Any currency you hold</DetailRow>
              ) : null}
              <DetailRow label="Expires">{day(data.expires_at) ?? "Never"}</DetailRow>
            </dl>

            {data.status === "active" ? (
              <section aria-label="Share" className="flex flex-col gap-2.5">
                <SectionLabel>Share</SectionLabel>
                <ShareBlock link={data} />
              </section>
            ) : null}

            <section aria-label="Payments" className="flex flex-col gap-2.5">
              <SectionLabel>Payments · {data.paid_count} paid</SectionLabel>
              {data.payments.length === 0 ? (
                <div className="rounded-xl border border-border bg-card">
                  <EmptyState title="No payments yet" description="Payments show here as soon as we see them." />
                </div>
              ) : (
                <ul className="overflow-hidden rounded-xl border border-border bg-card">
                  {data.payments.map((p) => (
                    <PaymentRow key={p.id} payment={p} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PaymentRow({ payment }: { payment: PaymentLinkPayment }) {
  const view = paymentStatusView(payment.status);
  return (
    <li className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-lg font-semibold">{payment.payer_name || "Customer"}</span>
        <span className="block truncate text-caption text-muted-foreground">
          {[methodLabel(payment.method, payment.currency), when(payment.created_at)].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <Amount
          value={payment.amount ?? null}
          currency={payment.currency ?? ""}
          direction={payment.status === "paid" ? "in" : undefined}
          size="sm"
        />
        <Badge tone={view.tone}>{view.label}</Badge>
      </span>
    </li>
  );
}
