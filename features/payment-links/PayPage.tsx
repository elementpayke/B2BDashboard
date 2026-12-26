"use client";

import { useEffect, useState, type ReactNode } from "react";
import MbokaLogo from "@/components/brand/MbokaLogo";
import { Notice } from "@/components/patterns/flow";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import ChoicePicker from "@/components/ui/ChoicePicker";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { countryName } from "@/lib/data/isoCountries";
import {
  EUR_BANK_COUNTRIES,
  methodLabel,
  normalizeAmountInput,
  payerErrors,
  publicPayApi,
  methodsForCurrency,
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
          <Notice tone="neutral" role="status" title="This link has already been paid">Nothing more to pay. If you think this is wrong, contact {data.businessName}.</Notice>
        ) : data.status !== "active" || data.methods.length === 0 ? (
          <Notice tone="neutral" role="status" title="This link isn’t taking payments right now">Contact {data.businessName} for another way to pay.</Notice>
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
      {link.amountMode === "open" && link.amount === "0.00" ? (
        <p className="font-display text-headline font-bold">Choose an amount</p>
      ) : (
        <Amount value={link.amount} currency={link.currency} size="hero" />
      )}
      {link.description ? <p className="text-lead text-muted-foreground">{link.description}</p> : null}
    </header>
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
  const [payCurrency, setPayCurrency] = useState(link.currency);
  const methods = payCurrency === link.currency ? link.methods : methodsForCurrency(payCurrency);
  const [method, setMethod] = useState(methods[0] || link.methods[0]!);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteLabel, setQuoteLabel] = useState<string | null>(null);
  const [country, setCountry] = useState<string>(EUR_BANK_COUNTRIES[0]);
  const [touched, setTouched] = useState(false);
  const start = useStartPayment(link.id);
  const { reset } = start;
  const errors = payerErrors({ name, email });

  // Back from the bank can restore this page from the back/forward cache with
  // the hand-off still "in progress"; let the payer start again.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [reset]);
  const isBank = method === "open_banking" || method === "crypto";
  const needsPhone = method === "momo" || method === "mpesa";
  const handingOff = start.isSuccess && start.data.next === "checkout";

  const submit = async () => {
    setTouched(true);
    if (errors.name || errors.email) return;
    if (needsPhone && phone.trim().length < 9) return;
    const chosen = link.amountMode === "open" ? normalizeAmountInput(amount) : null;
    if (link.amountMode === "open" && !chosen) return;
    let lockedQuote = quoteId;
    if (link.allowCrossCurrency && payCurrency !== link.currency) {
      try {
        const quote = await publicPayApi.quote(link.id, {
          pay_currency: payCurrency,
          method,
          ...(chosen ? { amount: chosen } : {}),
        });
        lockedQuote = quote.quote_id;
        setQuoteId(quote.quote_id);
        setQuoteError(null);
        setQuoteLabel(`You pay ${quote.pay_amount} ${quote.pay_currency}. They receive ${quote.receive_amount} ${quote.receive_currency}.`);
        if (!quoteId) return;
      } catch (err) {
        setQuoteError(err instanceof Error ? err.message : "Couldn’t lock a quote. Try again.");
        return;
      }
    }
    start.mutate(
      {
        method,
        payer: { name: name.trim(), email: email.trim(), ...(needsPhone ? { phone: phone.trim() } : {}) },
        ...(isBank && link.currency === "EUR" && method === "open_banking" ? { country_code: country } : {}),
        ...(chosen ? { amount: chosen } : {}),
        ...(lockedQuote ? { quote_id: lockedQuote } : {}),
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
      {methods.length > 1 ? (
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 text-label font-bold uppercase tracking-label text-subtle-foreground">How you’ll pay</legend>
          {methods.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={method === m}
              onClick={() => setMethod(m)}
              className={`flex min-h-11 items-center rounded-lg border px-3.5 text-left ${method === m ? "border-primary bg-accent" : "border-border"}`}
            >
              {methodLabel(m)}
            </button>
          ))}
        </fieldset>
      ) : (
        <div className="flex items-center gap-2">
          <Badge tone="brand" dot={false}>
            {methodLabel(method)}
          </Badge>
        </div>
      )}
      {link.allowCrossCurrency && link.payCurrencies.length > 0 ? (
        <ChoicePicker
          id="pay-currency"
          label="Pay in"
          labelStyle="form"
          title="Which currency will you pay in?"
          value={payCurrency}
          options={[link.currency, ...link.payCurrencies].map((c) => ({ value: c, label: c }))}
          onChange={(next) => {
            setPayCurrency(next);
            const nextMethods = next === link.currency ? link.methods : methodsForCurrency(next);
            setMethod(nextMethods[0] || method);
            setQuoteId(null);
            setQuoteLabel(null);
          }}
        />
      ) : null}
      {quoteLabel ? <Notice tone="neutral">{quoteLabel}</Notice> : null}
      {quoteError ? <Notice tone="danger">{quoteError}</Notice> : null}
      {link.amountMode === "open" ? (
        <Field label={`Amount (${link.currency})`} labelStyle="form" error={touched && !normalizeAmountInput(amount) ? "Enter an amount like 25.00." : undefined}>
          <Input value={amount} inputMode="decimal" mono onChange={(e) => setAmount(e.target.value)} />
        </Field>
      ) : null}
      <Field label="Your name" labelStyle="form" error={touched ? errors.name : undefined}>
        <Input value={name} autoComplete="name" maxLength={120} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field
        label="Email"
        labelStyle="form"
        error={touched ? errors.email : undefined}
        hint={isBank ? "For your receipt" : method === "interac" ? "The Interac request goes here" : "For your receipt"}
      >
        <Input value={email} type="email" autoComplete="email" inputMode="email" maxLength={254} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {needsPhone ? (
        <Field label="Phone" labelStyle="form" error={touched && phone.trim().length < 9 ? "Enter the phone that will approve this payment." : undefined}>
          <Input value={phone} inputMode="tel" autoComplete="tel" onChange={(e) => setPhone(e.target.value)} />
        </Field>
      ) : null}
      {method === "open_banking" && (payCurrency === "EUR" || link.currency === "EUR") ? (
        <ChoicePicker
          id="pay-bank-country"
          label="Your bank’s country"
          labelStyle="form"
          title="Where is your bank?"
          value={country}
          options={COUNTRY_OPTIONS}
          onChange={setCountry}
          searchable
        />
      ) : null}
      {start.isError ? <Notice tone="danger">{start.error.message}</Notice> : null}
      <Button type="submit" block loading={start.isPending || handingOff}>
        {link.allowCrossCurrency && payCurrency !== link.currency && !quoteId
          ? "See the locked amount"
          : method === "open_banking" ? "Continue to your bank" : method === "crypto" ? "Continue to checkout" : method === "interac" ? "Send me the Interac request" : method === "bank_transfer" ? "Show transfer details" : "Send the payment prompt"}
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
        action={<Button variant="secondary" onClick={() => payment.refetch()}>Check again</Button>}
      >
        {payment.error.message}
      </Notice>
    );
  }

  const p = payment.data;
  if (p.status === "paid") {
    return (
      <Notice title="Payment received" tone="success" role="status">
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
      <Notice title="This payment request expired" tone="neutral" role="status" action={again}>
        Start again to get a new one.
      </Notice>
    );
  }
  if (bankUnavailable && p.method === "open_banking") {
    return (
      <Notice title="We couldn’t open your bank" tone="warning" role="status" action={again}>
        Start again to go back to your bank.
      </Notice>
    );
  }
  if (p.method === "interac") {
    return (
      <Notice title="Check your email" tone="warning" role="status">
        We sent an Interac e-Transfer request to the email you entered. Accept it in your banking app and this page updates on its own.
      </Notice>
    );
  }
  if (p.method === "bank_transfer") {
    const details = p.instructions;
    return (
      <Notice title="Send the transfer" tone="warning" role="status">
        {details
          ? details.fields.map((f) => (
              <div key={f.label}>
                <strong>{f.label}:</strong> {f.value}
              </div>
            ))
          : "Use the account details from the previous step and include the payment reference."}
      </Notice>
    );
  }
  if (p.method === "momo" || p.method === "mpesa") {
    return (
      <Notice title="Approve the prompt on your phone" tone="warning" role="status">
        Enter your PIN if asked. This page updates on its own when the payment lands.
      </Notice>
    );
  }
  return (
    <Notice title="Waiting for your payment" tone="warning" role="status">
      This usually takes a minute, and this page updates on its own.
    </Notice>
  );
}
