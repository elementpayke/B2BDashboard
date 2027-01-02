"use client";

import { useState, type ReactNode } from "react";
import { DetailRow, Notice } from "@/components/patterns/flow";
import { Amount } from "@/components/ui/Amount";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  failureView,
  isCollect,
  isWalletTransfer,
  methodLabel,
  needsPhone,
  type PublicLink,
} from "@/lib/services/paymentLinks";
import { CopyLinkButton } from "./CopyLinkButton";
import PayFlow from "./PayFlow";
import { Center, Lone, PayShell, type Contact } from "./payParts";
import { usePublicInstructions, usePublicLink, usePublicPayment } from "./usePaymentLinks";

export default function PayPage({
  linkId,
  paymentId: initialPaymentId = null,
  bankUnavailable = false,
  detectedCountry = null,
  navigate = (href: string) => window.location.assign(href),
}: {
  linkId: string;
  /** `?payment=` when the payer comes back from their bank. */
  paymentId?: string | null;
  /** `?bank=unavailable`: the bank step couldn't be opened. */
  bankUnavailable?: boolean;
  /** Two-letter country of the payer's network, when the host tells us. */
  detectedCountry?: string | null;
  navigate?: (href: string) => void;
}) {
  const link = usePublicLink(linkId);
  const [paymentId, setPaymentId] = useState<string | null>(initialPaymentId);
  const [contact, setContact] = useState<Contact>({});

  const remember = (id: string | null, who: Contact = {}) => {
    setPaymentId(id);
    setContact(who);
    const url = id ? `/pay/${encodeURIComponent(linkId)}?payment=${encodeURIComponent(id)}` : `/pay/${encodeURIComponent(linkId)}`;
    window.history.replaceState(null, "", url);
  };

  let body: ReactNode;
  if (link.isPending) {
    body = (
      <div className="flex flex-col gap-3 pb-6" aria-busy="true" aria-label="Loading payment">
        <Skeleton className="h-11 w-2/3 rounded-sm" />
        <Skeleton className="h-18 w-full rounded-xl" />
        <Skeleton className="h-18 w-full rounded-xl" />
        <Skeleton className="h-18 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-lg" />
      </div>
    );
  } else if (link.isError) {
    body = (
      <Lone>
        <Center
          mark="bad"
          role="alert"
          title="This payment link isn’t available"
          actions={<Button onClick={() => link.refetch()}>Try again</Button>}
        >
          {link.error.message}
        </Center>
      </Lone>
    );
  } else {
    const data = link.data;
    if (paymentId) {
      body = (
        <Lone link={data}>
          <PaymentProgress
            link={data}
            paymentId={paymentId}
            contact={contact}
            bankUnavailable={bankUnavailable}
            onRestart={() => remember(null)}
          />
        </Lone>
      );
    } else if (data.status === "paid") {
      body = (
        <Lone link={data}>
          <Center mark="ok" title="This link has already been paid">
            Nothing more to pay. If you think this is wrong, contact {data.businessName}.
          </Center>
        </Lone>
      );
    } else if (data.status === "expired") {
      body = (
        <Lone link={data}>
          <Center mark="wait" title="This link has expired">
            Ask {data.businessName} for a new link. You haven’t been charged.
          </Center>
        </Lone>
      );
    } else if (data.status !== "active" || data.payOptions.length === 0) {
      body = (
        <Lone link={data}>
          <Center mark="wait" title="This link isn’t taking payments right now">
            Contact {data.businessName} for another way to pay.
          </Center>
        </Lone>
      );
    } else {
      return <PayFlow link={data} detectedCountry={detectedCountry} onStarted={remember} navigate={navigate} />;
    }
  }

  return <PayShell>{body}</PayShell>;
}

function PaymentProgress({
  link,
  paymentId,
  contact,
  bankUnavailable,
  onRestart,
}: {
  link: PublicLink;
  paymentId: string;
  contact: Contact;
  bankUnavailable: boolean;
  onRestart: () => void;
}) {
  const payment = usePublicPayment(link.id, paymentId);
  const needsDetails = payment.data?.next === "instructions" && !payment.data.instructions;
  const details = usePublicInstructions(link.id, paymentId, Boolean(needsDetails));
  const canRetry = link.status === "active";
  const another = canRetry ? (
    <Button variant="link" onClick={onRestart}>
      Pay another way
    </Button>
  ) : null;
  const live = (
    <Notice tone="neutral" role="status">
      Waiting for your payment. This page updates on its own.
    </Notice>
  );

  if (payment.isPending) {
    return (
      <div aria-busy="true" aria-label="Checking your payment">
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }
  if (payment.isError) {
    return (
      <Center
        mark="bad"
        role="alert"
        title="We couldn’t check your payment"
        actions={<Button variant="secondary" onClick={() => payment.refetch()}>Check again</Button>}
      >
        {payment.error.message}
      </Center>
    );
  }
  if (needsDetails && details.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading transfer details">
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }
  if (needsDetails && (details.isError || !details.data)) {
    return (
      <Center
        mark="bad"
        role="alert"
        title="We couldn’t load the transfer details"
        actions={<Button variant="secondary" onClick={() => details.refetch()}>Check again</Button>}
      >
        {details.error?.message ?? "Try again in a few minutes."}
      </Center>
    );
  }

  const p = { ...payment.data, instructions: payment.data.instructions ?? details.data ?? null };
  const currency = p.instructions?.currency ?? link.currency;
  if (p.status === "paid") {
    return (
      <Center mark="ok" title="Payment received">
        {link.businessName} has your payment for {link.title}.
        <dl className="mt-3 rounded-xl border border-border bg-card px-4 py-1.5 text-left">
          {contact.payAmount && contact.payCurrency ? (
            <DetailRow label="You paid" strong>
              <Amount value={contact.payAmount} currency={contact.payCurrency} />
            </DetailRow>
          ) : null}
          {contact.receiveAmount && contact.receiveCurrency && contact.receiveCurrency !== contact.payCurrency ? (
            <DetailRow label={`${link.businessName} got`}>
              <Amount value={contact.receiveAmount} currency={contact.receiveCurrency} size="sm" />
            </DetailRow>
          ) : null}
          <DetailRow label="Paid with">{contact.label ?? methodLabel(p.method, currency)}</DetailRow>
          <DetailRow label="Paid to">{link.businessName}</DetailRow>
          {p.instructions?.reference ? (
            <DetailRow label="Reference">
              <span className="font-mono">{p.instructions.reference}</span>
            </DetailRow>
          ) : null}
        </dl>
        <p className="pt-3">
          {contact.email ? (
            <>
              We’re emailing your receipt to <strong className="text-foreground">{contact.email}</strong>.{" "}
            </>
          ) : null}
          You can close this page.
        </p>
      </Center>
    );
  }
  if (p.status === "failed") {
    const view = failureView(p.method, p.failureReason, currency);
    return (
      <Center
        mark="bad"
        role="alert"
        title={view.title}
        actions={
          canRetry ? (
            <>
              <Button onClick={onRestart}>{view.cta}</Button>
              {another}
            </>
          ) : null
        }
      >
        {view.text}
      </Center>
    );
  }
  if (p.status === "expired") {
    const view = failureView(p.method, "timed_out", currency);
    return (
      <Center mark="wait" title={view.title} actions={canRetry ? <Button onClick={onRestart}>{view.cta}</Button> : null}>
        {view.text}
      </Center>
    );
  }
  if (bankUnavailable && p.method === "open_banking") {
    return (
      <Center mark="wait" title="We couldn’t open your bank" actions={canRetry ? <Button onClick={onRestart}>Start again</Button> : null}>
        Nothing was taken. Start again to go back to your bank.
      </Center>
    );
  }
  if (p.method === "interac") {
    return (
      <Center mark="spin" title="Check your email" actions={<>{live}{another}</>}>
        We sent an Interac request to{" "}
        {contact.email ? <strong className="text-foreground">{contact.email}</strong> : "the email you entered"}. Approve it in
        your bank to finish.
      </Center>
    );
  }
  // Back from a hosted page, or a bank payment with nothing more to show: just wait.
  const settling = isCollect(p.method) && p.next === "none";
  if (needsPhone(p.method) && !settling) {
    return (
      <Center mark="spin" title="Check your phone" actions={<>{live}{another}</>}>
        We sent {contact.label ? `a ${contact.label} prompt` : "a prompt"} to{" "}
        {contact.phone ? <strong className="font-mono text-foreground">{contact.phone}</strong> : "your phone"}. Enter your{" "}
        {p.method === "mpesa" ? "M-Pesa" : "mobile money"} PIN to pay
        {contact.payAmount && contact.payCurrency ? (
          <>
            {" "}
            <Amount value={contact.payAmount} currency={contact.payCurrency} size="sm" />
          </>
        ) : null}
        .
      </Center>
    );
  }
  if (p.method === "bank_transfer" || (p.method === "bank_collect" && !settling)) {
    const wallet = isWalletTransfer(p.method, currency);
    return (
      <div className="flex flex-col gap-3.5">
        <div>
          <h2 className="font-display text-page-sm font-bold leading-heading tracking-heading">
            {wallet ? "Send to this address" : "Send a bank transfer"}
          </h2>
          <p className="pt-1 text-lead text-muted-foreground">
            {wallet
              ? "Send exactly this amount on the network shown."
              : "Use these details in your banking app. Include the reference so we can match your payment."}
          </p>
        </div>
        {p.instructions ? (
          <dl className="rounded-xl border border-border bg-card px-4 py-1.5">
            {p.instructions.fields.map((f) => (
              <DetailRow key={f.label} label={f.label}>
                <span className="inline-flex items-center gap-1">
                  <span className="break-all font-mono">{f.value}</span>
                  <CopyLinkButton url={f.value} label="Copy" variant="ghost" size="sm" className="min-h-11" title={`Copy ${f.label.toLowerCase()}`} />
                </span>
              </DetailRow>
            ))}
          </dl>
        ) : (
          <Notice tone="neutral" role="note">
            Use the details from the previous step and include the payment reference.
          </Notice>
        )}
        {wallet ? null : (
          <Notice tone="warning" role="note">
            Without the reference we may not be able to match your transfer.
          </Notice>
        )}
        {live}
        <p className="text-body-lg text-muted-foreground">
          {wallet ? "Arrives in a few minutes." : "Bank transfers can take 1 to 2 business days."} You can close this page.
        </p>
        {another ? <div>{another}</div> : null}
      </div>
    );
  }
  return (
    <Center mark="spin" title={p.method === "crypto" || isCollect(p.method) ? "Confirming your payment" : "Confirming with your bank"} actions={another}>
      This usually takes a few seconds. You can close this page and we’ll still record the payment.
    </Center>
  );
}
