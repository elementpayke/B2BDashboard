"use client";

import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  linkStatusView,
  methodLabel,
  paymentStatusView,
  type PaymentLinkPayment,
} from "@/lib/services/paymentLinks";
import { CopyLinkButton } from "./CopyLinkButton";
import { useLink, useSetLinkStatus } from "./usePaymentLinks";

const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

export default function PaymentLinkDetail({
  entityId,
  linkId,
  onClose,
}: {
  entityId: string;
  linkId: string | null;
  onClose: () => void;
}) {
  const link = useLink(entityId, linkId);
  const setStatus = useSetLinkStatus(entityId);
  const data = link.data;
  const status = data ? linkStatusView(data.status) : null;

  return (
    <Dialog open={Boolean(linkId)} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent
        size="lg"
        title={data?.title ?? "Payment link"}
        description={data ? `${data.kind === "one_time" ? "One payment" : "Many payments"} · ${data.methods.map(methodLabel).join(" or ")}` : undefined}
        footer={
          data && data.status !== "paid" ? (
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
            action={<Button onClick={() => link.refetch()}>Try again</Button>}
          />
        ) : data && status ? (
          <div className="flex flex-col gap-4">
            <section className="flex flex-col gap-3 rounded-xl border border-border bg-muted p-4">
              <div className="flex items-center justify-between gap-3">
                <Amount value={data.amount} currency={data.currency} size="lg" />
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>
              {data.description ? <p className="text-body text-muted-foreground">{data.description}</p> : null}
              <span className="break-all font-mono text-body text-muted-foreground">{data.url}</span>
              <div className="flex flex-wrap gap-2">
                <CopyLinkButton url={data.url} variant="secondary" size="sm" className="min-h-11" />
              </div>
              {data.status === "paused" ? (
                <p className="text-body text-muted-foreground">Paused: customers who open the link can’t pay until you turn it back on.</p>
              ) : null}
            </section>

            {setStatus.isError ? (
              <p role="alert" className="rounded-md bg-destructive-tint px-3.5 py-2.5 text-body font-semibold text-destructive-text">
                {setStatus.error.message}
              </p>
            ) : null}

            <section aria-label="Payments" className="flex flex-col gap-2">
              <h3 className="text-label font-bold uppercase tracking-label text-subtle-foreground">
                Payments · {data.paid_count} paid
              </h3>
              {data.payments.length === 0 ? (
                <p className="text-body text-muted-foreground">No one has paid this link yet.</p>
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
          {[methodLabel(payment.method), when(payment.created_at)].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {payment.amount && payment.currency ? (
          <Amount value={payment.amount} currency={payment.currency} direction="in" size="sm" />
        ) : (
          <span className="font-mono text-body">—</span>
        )}
        <Badge tone={view.tone}>{view.label}</Badge>
      </span>
    </li>
  );
}
