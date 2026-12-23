"use client";

import { useState, type ReactNode } from "react";
import MbokaLogo from "@/components/brand/MbokaLogo";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import ChoicePicker from "@/components/ui/ChoicePicker";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { countryName } from "@/lib/data/isoCountries";
import { cn } from "@/lib/utils";
import {
  EUR_BANK_COUNTRIES,
  methodLabel,
  payerErrors,
  publicPayApi,
  type PublicLink,
  type PublicPayment,
} from "@/lib/services/paymentLinks";
import { usePublicLink, usePublicPayment, useStartPayment } from "./usePaymentLinks";

const COUNTRY_OPTIONS = EUR_BANK_COUNTRIES.map((code) => ({ value: code, label: countryName(code) ?? code }));

export default function PayPage({
  linkId,
  paymentId: initialPaymentId = null,
  bankUnavailable = false,
  navigate = (href: string) => window.location.assign(href),
}: {
  linkId: string;
  /** `?payment=` when the payer comes back from their bank. */
  paymentId?: string | null;
  /** `?bank=unavailable`: the bank step couldn't be opened. */
  bankUnavailable?: boolean;
  navigate?: (href: string) => void;
}) {
  const link = usePublicLink(linkId);
  const [paymentId, setPaymentId] = useState<string | null>(initialPaymentId);

  const remember = (id: string | null) => {
    setPaymentId(id);
    const url = id ? `/pay/${encodeURIComponent(linkId)}?payment=${encodeURIComponent(id)}` : `/pay/${encodeURIComponent(linkId)}`;
    window.history.replaceState(null, "", url);
  };

  let body: ReactNode;
  if (link.isPending) {
    body = (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading payment">
        <Skeleton className="h-6 w-1/2 rounded-sm" />
        <Skeleton className="h-10 w-2/3 rounded-sm" />
        <Skeleton className="h-12 w-full rounded-md" />
        <Skeleton className="h-12 w-full rounded-md" />
      </div>
    );
  } else if (link.isError) {
    body = (
      <EmptyState
        tone="error"
        title="This payment link isn’t available"
        description={link.error.message}
        action={<Button onClick={() => link.refetch()}>Try again</Button>}
      />
    );
  } else {
    const data = link.data;
    body = (
      <>
        <LinkSummary link={data} />
        {paymentId ? (
          <PaymentProgress
            link={data}
            paymentId={paymentId}
            bankUnavailable={bankUnavailable}
            onRestart={() => remember(null)}
          />
        ) : data.status === "paid" ? (
          <Notice title="This link has already been paid">Nothing more to pay. If you think this is wrong, contact {data.businessName}.</Notice>
        ) : data.status !== "active" || data.methods.length === 0 ? (
          <Notice title="This link isn’t taking payments right now">Contact {data.businessName} for another way to pay.</Notice>
        ) : (
          <PayerForm link={data} onStarted={remember} navigate={navigate} />
        )}
      </>
    );
  }

  return (
    <main data-slot="pay-page" className="flex min-h-dvh flex-col items-center bg-background px-4 py-8 text-foreground desktop:py-16">
      <div className="flex w-full max-w-lg flex-col gap-5">
        <MbokaLogo size={28} />
        <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 desktop:p-8">{body}</section>
        <p className="text-caption text-subtle-foreground">
          Payments are processed securely by Mboka, a product of ElementPay. Mboka never sees your banking password.
        </p>
      </div>
    </main>
  );
}

function LinkSummary({ link }: { link: PublicLink }) {
  return (
    <header className="flex flex-col gap-2">
      <span className="text-label font-bold uppercase tracking-label text-subtle-foreground">{link.businessName}</span>
      <h1 className="font-display text-headline font-bold tracking-title">{link.title}</h1>
      <Amount value={link.amount} currency={link.currency} size="hero" />
      {link.description ? <p className="text-lead text-muted-foreground">{link.description}</p> : null}
    </header>
  );
}

function Notice({ title, tone = "neutral", children, action }: { title: string; tone?: "neutral" | "success" | "danger" | "warning"; children: ReactNode; action?: ReactNode }) {
  const surface =
    tone === "success" ? "bg-success-tint" : tone === "danger" ? "bg-destructive-tint" : tone === "warning" ? "bg-warning-tint" : "bg-muted";
  return (
    <div role="status" className={cn("flex flex-col gap-2 rounded-xl p-4", surface)}>
      <h2 className="font-display text-title font-bold">{title}</h2>
      <p className="text-body-lg text-muted-foreground">{children}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

function PayerForm({
  link,
  onStarted,
  navigate,
}: {
  link: PublicLink;
  onStarted: (paymentId: string) => void;
  navigate: (href: string) => void;
}) {
  const method = link.methods[0]!;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState<string>(EUR_BANK_COUNTRIES[0]);
  const [touched, setTouched] = useState(false);
  const start = useStartPayment(link.id);
  const errors = payerErrors({ name, email });
  const isBank = method === "open_banking";
  const handingOff = start.isSuccess && start.data.next === "checkout";

  const submit = () => {
    setTouched(true);
    if (errors.name || errors.email) return;
    start.mutate(
      {
        method,
        payer: { name: name.trim(), email: email.trim() },
        ...(isBank && link.currency === "EUR" ? { country_code: country } : {}),
      },
      {
        onSuccess: (payment: PublicPayment) => {
          if (payment.next === "checkout") navigate(publicPayApi.checkoutHref(link.id, payment.id));
          else onStarted(payment.id);
        },
      },
    );
  };

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center gap-2">
        <Badge tone="brand" dot={false}>
          {methodLabel(method)}
        </Badge>
        <span className="text-body text-muted-foreground">
          {isBank ? "Approve the payment in your banking app." : "We’ll send an Interac request to your email."}
        </span>
      </div>
      <Field label="Your name" labelStyle="form" error={touched ? errors.name : undefined}>
        <Input value={name} autoComplete="name" maxLength={120} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field
        label="Email"
        labelStyle="form"
        error={touched ? errors.email : undefined}
        hint={isBank ? "For your receipt" : "The Interac request goes here"}
      >
        <Input value={email} type="email" autoComplete="email" inputMode="email" maxLength={254} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {isBank && link.currency === "EUR" ? (
        <div className="flex flex-col gap-1.5">
          <span aria-hidden="true" className="text-lead font-semibold leading-snug text-foreground">
            Your bank’s country
          </span>
          <ChoicePicker
            id="pay-bank-country"
            label="Your bank’s country"
            title="Where is your bank?"
            value={country}
            options={COUNTRY_OPTIONS}
            onChange={setCountry}
            searchable
            hideLabel
          />
        </div>
      ) : null}
      {start.isError ? (
        <p role="alert" className="rounded-md bg-destructive-tint px-3.5 py-2.5 text-body font-semibold text-destructive-text">
          {start.error.message}
        </p>
      ) : null}
      <Button type="submit" block loading={start.isPending || handingOff}>
        {isBank ? "Continue to your bank" : "Send me the Interac request"}
      </Button>
    </form>
  );
}

function PaymentProgress({
  link,
  paymentId,
  bankUnavailable,
  onRestart,
}: {
  link: PublicLink;
  paymentId: string;
  bankUnavailable: boolean;
  onRestart: () => void;
}) {
  const payment = usePublicPayment(link.id, paymentId);
  const canRetry = link.status === "active";
  const again = canRetry ? (
    <Button variant="secondary" onClick={onRestart}>
      Start again
    </Button>
  ) : null;

  if (payment.isPending) {
    return (
      <div aria-busy="true" aria-label="Checking your payment">
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }
  if (payment.isError) {
    return (
      <Notice
        title="We couldn’t check your payment"
        tone="danger"
        action={<Button onClick={() => payment.refetch()}>Check again</Button>}
      >
        {payment.error.message}
      </Notice>
    );
  }

  const p = payment.data;
  if (p.status === "paid") {
    return (
      <Notice title="Payment received" tone="success">
        {link.businessName} has your payment. You can close this page.
      </Notice>
    );
  }
  if (p.status === "failed") {
    return (
      <Notice title="Your payment didn’t go through" tone="danger" action={again}>
        Your bank didn’t complete the payment. You can try again.
      </Notice>
    );
  }
  if (p.status === "expired") {
    return (
      <Notice title="This payment request expired" action={again}>
        Start again to get a new one.
      </Notice>
    );
  }
  if (bankUnavailable && p.method === "open_banking") {
    return (
      <Notice title="We couldn’t open your bank" tone="warning" action={again}>
        Start again to go back to your bank.
      </Notice>
    );
  }
  return p.method === "interac" ? (
    <Notice title="Check your email" tone="warning">
      We sent an Interac e-Transfer request to the email you entered. Accept it in your banking app and this page updates on its own.
    </Notice>
  ) : (
    <Notice title="Waiting for your bank" tone="warning">
      Your bank is confirming the payment. This usually takes a minute, and this page updates on its own.
    </Notice>
  );
}
