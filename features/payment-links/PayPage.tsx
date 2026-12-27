"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import MbokaLogo from "@/components/brand/MbokaLogo";
import MbokaMark from "@/components/brand/MbokaMark";
import { DetailRow, Flag, Initials, Notice, PickList, PickRow, SearchBox, SectionLabel } from "@/components/patterns/flow";
import { Amount, formatAmount } from "@/components/ui/Amount";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { QK } from "@/lib/api/queryKeys";
import { countryName } from "@/lib/data/isoCountries";
import { cn } from "@/lib/utils";
import {
  countryFlagUrl,
  failureView,
  isWalletTransfer,
  methodCta,
  methodLabel,
  methodPayerHint,
  needsEmail,
  needsPhone,
  normalizeAmountInput,
  payOptionKey,
  payerFormErrors,
  publicPayApi,
  startPayOption,
  type PayOption,
  type PublicLink,
  type PublicPayment,
} from "@/lib/services/paymentLinks";
import { CopyLinkButton } from "./CopyLinkButton";
import MethodMark from "./MethodMark";
import { onRadioKeyDown } from "./radioKeys";
import { usePublicLink, usePublicPayment, useStartPayment } from "./usePaymentLinks";

const MBOKA_URL = "https://www.mboka.finance";
const ELEMENTPAY_URL = "https://www.elementpay.net";

/** What the payer typed, kept so the waiting screen can say where we sent the request. */
type Contact = { email?: string; phone?: string };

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
  let wide = false;
  if (link.isPending) {
    body = (
      <div className="flex flex-col gap-3 pb-6" aria-busy="true" aria-label="Loading payment">
        <Skeleton className="h-11 w-2/3 rounded-sm" />
        <Skeleton className="h-10 w-1/2 rounded-sm" />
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
      wide = true;
      body = <PayerForm link={data} detectedCountry={detectedCountry} onStarted={remember} navigate={navigate} />;
    }
  }

  return (
    <main data-slot="pay-page" className="relative flex min-h-dvh flex-col text-foreground desktop:items-center desktop:justify-center desktop:p-8">
      <div
        className={cn(
          "relative z-10 mx-auto flex w-full flex-1 flex-col gap-3.5 px-4 pt-3.5",
          "desktop:flex-none desktop:rounded-3xl desktop:border desktop:border-border desktop:bg-card desktop:p-8 desktop:shadow-modal",
          wide ? "max-w-lg desktop:max-w-5xl" : "max-w-lg",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <a
            href={MBOKA_URL}
            target="_blank"
            rel="noopener"
            aria-label="Mboka, opens in a new tab"
            className="inline-flex min-h-11 items-center rounded-sm no-underline outline-none focus-visible:shadow-focus"
          >
            <MbokaLogo size={28} />
          </a>
          <span className="text-caption text-subtle-foreground">Secure payment</span>
        </div>
        {body}
      </div>
    </main>
  );
}

function PoweredBy() {
  return (
    <a
      href={ELEMENTPAY_URL}
      target="_blank"
      rel="noopener"
      className="inline-flex min-h-11 items-center font-semibold text-muted-foreground underline underline-offset-4 outline-none hover:text-link focus-visible:shadow-focus"
    >
      Powered by ElementPay
    </a>
  );
}

function Merchant({ link }: { link: PublicLink }) {
  return (
    <div className="flex items-center gap-3">
      <Initials name={link.businessName} />
      <div className="min-w-0">
        <span className="block text-label font-bold uppercase tracking-label text-subtle-foreground">{link.businessName}</span>
        <h1 className="font-display text-headline font-bold tracking-title">{link.title}</h1>
        {link.description ? <p className="text-body-lg text-muted-foreground">{link.description}</p> : null}
      </div>
    </div>
  );
}

/** A single-column state: who is asking, then what happened. */
function Lone({ link, children }: { link?: PublicLink; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3.5 pb-6 desktop:pb-0">
      {link ? <Merchant link={link} /> : null}
      {children}
      <p className="mt-auto pt-3 text-center text-caption text-subtle-foreground">
        Payments are processed by Mboka. Mboka never sees your banking password.
        <br />
        <PoweredBy />
      </p>
    </div>
  );
}

const MARK_ICONS = {
  bad: "M6 6l12 12M18 6L6 18",
  wait: "M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z",
} as const;

function Center({
  mark,
  title,
  children,
  actions,
  role = "status",
}: {
  mark: "spin" | "ok" | "bad" | "wait";
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <div role={role} className="flex flex-col items-center gap-3 px-2 py-6 text-center">
      {mark === "spin" || mark === "ok" ? (
        <span aria-hidden className="flex size-20 items-center justify-center rounded-pill bg-accent">
          <MbokaMark size={44} title={null} spin={mark === "spin"} motion={mark === "ok" ? "settlement" : "static"} />
        </span>
      ) : (
        <span
          aria-hidden
          className={cn(
            "flex size-14 items-center justify-center rounded-pill",
            mark === "bad" ? "bg-destructive-tint text-destructive" : "bg-muted text-muted-foreground",
          )}
        >
          <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d={MARK_ICONS[mark]} />
          </svg>
        </span>
      )}
      <h2 className="font-display text-page-sm font-bold leading-heading tracking-heading">{title}</h2>
      <div className="max-w-md text-lead leading-body text-muted-foreground">{children}</div>
      {actions ? <div className="flex w-full flex-col items-stretch gap-2 pt-1">{actions}</div> : null}
    </div>
  );
}

const placeName = (option: PayOption) =>
  option.countryCode ? (countryName(option.countryCode) ?? option.countryCode) : "Any country";

const methodNames = (option: PayOption) => option.methods.map((m) => methodLabel(m, option.currency)).join(", ");

function CountryList({
  options,
  current,
  onPick,
  labelledBy,
}: {
  options: PayOption[];
  current: PayOption | null;
  onPick: (option: PayOption) => void;
  labelledBy?: string;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle ? options.filter((o) => `${placeName(o)} ${o.currency}`.toLowerCase().includes(needle)) : options;
  return (
    <div className="flex flex-col gap-3">
      {options.length > 8 ? <SearchBox label="Search countries" placeholder="Search countries" value={query} onChange={setQuery} /> : null}
      {shown.length === 0 ? (
        <p className="text-body-lg text-muted-foreground">No country matches that. Try another spelling.</p>
      ) : (
        <PickList label={labelledBy ? undefined : "Country"} labelledBy={labelledBy}>
          {shown.map((o) => (
            <PickRow
              key={payOptionKey(o)}
              leading={<Flag url={countryFlagUrl(o.countryCode)} className="size-9" />}
              title={placeName(o)}
              meta={
                <>
                  {methodNames(o)} · pay in <span className="font-mono">{o.currency}</span>
                </>
              }
              wrapMeta
              selected={current ? payOptionKey(current) === payOptionKey(o) : false}
              onClick={() => onPick(o)}
            />
          ))}
        </PickList>
      )}
    </div>
  );
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function PayerForm({
  link,
  detectedCountry,
  onStarted,
  navigate,
}: {
  link: PublicLink;
  detectedCountry: string | null;
  onStarted: (paymentId: string, contact: Contact) => void;
  navigate: (href: string) => void;
}) {
  const options = link.payOptions;
  const [option, setOption] = useState<PayOption | null>(() => startPayOption(options, detectedCountry));
  const [method, setMethod] = useState(option?.methods[0] ?? "");
  const [sheet, setSheet] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  /** The open amount a quote was asked for; set when the payer leaves the field or submits. */
  const [quotedAmount, setQuotedAmount] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const start = useStartPayment(link.id);
  const { reset } = start;

  // Back from the bank can restore this page from the back/forward cache with
  // the hand-off still "in progress"; let the payer start again.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [reset]);

  const open = link.amountMode === "open";
  const typed = open ? normalizeAmountInput(amount) : null;
  const cross = Boolean(option && option.currency !== link.currency);
  const receive = open ? quotedAmount : link.amount;
  const quote = useQuery({
    queryKey: [QK.publicLinkQuote, link.id, option?.currency, method, receive],
    queryFn: () =>
      publicPayApi.quote(link.id, { pay_currency: option!.currency, method, ...(open && receive ? { amount: receive } : {}) }),
    enabled: cross && Boolean(option && method && receive),
    retry: false,
    staleTime: Infinity,
  });
  const now = useNow(cross && Boolean(quote.data));
  const msLeft = quote.data ? Date.parse(quote.data.expires_at) - now : null;
  const quoteExpired = msLeft !== null && msLeft <= 0;

  const choose = (next: PayOption) => {
    setOption(next);
    setMethod(next.methods[0] ?? "");
    setSheet(false);
    start.reset();
  };

  if (!option) {
    return (
      <Lone link={link}>
        {!open ? <Amount value={link.amount} currency={link.currency} size="hero" /> : null}
        <section className="flex flex-col gap-3">
          <div>
            <h2 id="pay-from-title" className="font-display text-headline font-bold tracking-title">
              Where are you paying from?
            </h2>
            <p className="pt-1 text-body-lg text-muted-foreground">Pick the country of your bank or mobile money account.</p>
          </div>
          <CountryList options={options} current={null} onPick={choose} labelledBy="pay-from-title" />
        </section>
      </Lone>
    );
  }

  const currency = option.currency;
  const errors = payerFormErrors({ method, currency, name, email, phone });
  const amountError = open && !typed ? "Enter an amount like 25.00." : undefined;
  const handingOff = start.isSuccess && start.data.next === "checkout";
  const payAmount = cross ? (quote.data?.pay_amount ?? null) : open ? typed : link.amount;
  const cta = methodCta(method, currency);
  const waitingForQuote = cross && !quote.data;
  const buttonLabel =
    waitingForQuote && open && !quotedAmount
      ? "See what you’ll pay"
      : payAmount && formatAmount(payAmount)
        ? `${cta} · ${formatAmount(payAmount)} ${currency}`
        : cta;

  const submit = () => {
    setTouched(true);
    if (errors.name || errors.email || errors.phone || amountError) return;
    if (cross) {
      if (open && typed !== quotedAmount) {
        setQuotedAmount(typed);
        return;
      }
      if (!quote.data || quoteExpired) return;
    }
    const who: Contact = {
      ...(needsEmail(method, currency) ? { email: email.trim() } : {}),
      ...(needsPhone(method) ? { phone: phone.trim() } : {}),
    };
    start.mutate(
      {
        method,
        payer: { name: name.trim(), ...who },
        ...(method === "open_banking" && currency === "EUR" && option.countryCode ? { country_code: option.countryCode } : {}),
        ...(open && typed ? { amount: typed } : {}),
        ...(cross && quote.data ? { quote_id: quote.data.quote_id } : {}),
      },
      {
        onSuccess: (payment: PublicPayment) => {
          if (payment.next === "checkout") navigate(publicPayApi.checkoutHref(link.id, payment.id));
          else onStarted(payment.id, who);
        },
      },
    );
  };

  const fields = (
    <div className="flex flex-col gap-2.5 bg-accent px-3.5 pb-3.5 pt-1">
      <Field label="Your name" labelStyle="form" error={touched ? errors.name : undefined}>
        <Input value={name} autoComplete="name" maxLength={120} onChange={(e) => setName(e.target.value)} />
      </Field>
      {needsPhone(method) ? (
        <Field
          label={method === "mpesa" ? "M-Pesa number" : "Mobile money number"}
          labelStyle="form"
          error={touched ? errors.phone : undefined}
        >
          <Input value={phone} mono inputMode="tel" autoComplete="tel" maxLength={20} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      ) : null}
      {needsEmail(method, currency) ? (
        <Field
          label={method === "interac" ? "Email for the Interac request" : "Email for your receipt"}
          labelStyle="form"
          error={touched ? errors.email : undefined}
        >
          <Input value={email} type="email" autoComplete="email" inputMode="email" maxLength={254} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      ) : null}
    </div>
  );

  const multi = options.length > 1;
  const from = (
    <>
      <span className="text-muted-foreground">Paying from</span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-lead font-bold text-foreground">
        <Flag url={countryFlagUrl(option.countryCode)} className="size-5" />
        <span className="truncate">{placeName(option)}</span>
      </span>
      {multi ? <span className="shrink-0 font-display font-bold text-link">Change</span> : null}
    </>
  );
  const fromClass = "-mx-4 -mb-4 flex min-h-11 items-center gap-2 border-t border-border px-4 text-left text-body-lg";

  return (
    <form
      className="flex flex-1 flex-col gap-3.5 desktop:grid desktop:flex-none desktop:grid-cols-5 desktop:items-start desktop:gap-8"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <section
        aria-label="Payment summary"
        className="flex flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-card p-4 desktop:col-span-2 desktop:col-start-4 desktop:row-start-1"
      >
        <Merchant link={link} />
        {open ? (
          <Field
            label={cross ? `Amount in ${link.currency}` : "Amount"}
            labelStyle="form"
            error={touched ? amountError : undefined}
            hint={
              link.minAmount && link.maxAmount ? (
                <>
                  From <Amount value={link.minAmount} currency={link.currency} size="sm" /> to{" "}
                  <Amount value={link.maxAmount} currency={link.currency} size="sm" />
                </>
              ) : undefined
            }
          >
            <Input
              value={amount}
              mono
              inputMode="decimal"
              placeholder="25.00"
              onChange={(e) => setAmount(e.target.value)}
              onBlur={() => (cross && typed ? setQuotedAmount(typed) : undefined)}
            />
          </Field>
        ) : null}
        {cross ? (
          quote.data ? (
            <div className="flex flex-col gap-1">
              <span className="text-label font-bold uppercase tracking-label text-subtle-foreground">You pay</span>
              <Amount value={quote.data.pay_amount} currency={currency} size="hero" />
              <p className="text-body leading-body text-muted-foreground">
                {link.businessName} receives <Amount value={quote.data.receive_amount} currency={quote.data.receive_currency} size="sm" />
                {quote.data.rate ? (
                  <span className="font-mono">
                    {" "}
                    · 1 {quote.data.receive_currency} = {quote.data.rate} {currency}
                  </span>
                ) : null}
                <br />
                {quoteExpired ? "This rate has run out." : <>Rate held for <span className="font-mono">{clock(msLeft ?? 0)}</span>. No extra fees.</>}
              </p>
            </div>
          ) : quote.isFetching ? (
            <div aria-busy="true" aria-label="Working out what you pay">
              <Skeleton className="h-10 w-2/3 rounded-sm" />
            </div>
          ) : null
        ) : !open ? (
          <Amount value={link.amount} currency={link.currency} size="hero" />
        ) : null}
        {multi ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setSheet(true)}
            className={cn(fromClass, "w-auto cursor-pointer outline-none hover:bg-muted focus-visible:shadow-focus")}
          >
            {from}
          </button>
        ) : (
          <div className={fromClass}>{from}</div>
        )}
      </section>

      <div className="flex flex-col gap-3.5 desktop:col-span-3 desktop:col-start-1 desktop:row-span-2 desktop:row-start-1">
        {cross && quoteExpired ? (
          <Notice
            tone="warning"
            title="Rate expired"
            action={
              <Button type="button" variant="secondary" size="sm" onClick={() => quote.refetch()}>
                Get a new rate
              </Button>
            }
          >
            The rate we held for you has run out. Get a new one to continue.
          </Notice>
        ) : null}
        {quote.isError ? (
          <Notice
            tone="danger"
            title="We couldn’t work out what you pay"
            action={
              <Button type="button" variant="secondary" size="sm" onClick={() => quote.refetch()}>
                Try again
              </Button>
            }
          >
            {quote.error.message}
          </Notice>
        ) : null}
        <section className="flex flex-col gap-2.5">
          <SectionLabel id="pay-with">Pay with</SectionLabel>
          <ul
            role={option.methods.length > 1 ? "radiogroup" : undefined}
            aria-labelledby="pay-with"
            className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card"
          >
            {option.methods.map((m) => {
              const on = m === method;
              const text = (
                <>
                  <MethodMark method={m} currency={currency} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-title font-bold leading-snug">{methodLabel(m, currency)}</span>
                    <span className="block truncate text-body-lg leading-snug text-muted-foreground">{methodPayerHint(m, currency)}</span>
                  </span>
                </>
              );
              const rowClass = cn("flex min-h-14 w-full items-center gap-3.5 px-3.5 py-2 text-left", on && "bg-accent");
              return (
                <li key={m} role={option.methods.length > 1 ? "presentation" : undefined}>
                  {option.methods.length > 1 ? (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      tabIndex={on ? 0 : -1}
                      onKeyDown={onRadioKeyDown}
                      onClick={() => setMethod(m)}
                      className={cn(rowClass, "cursor-pointer outline-none hover:bg-muted focus-visible:shadow-focus", on && "hover:bg-accent")}
                    >
                      {text}
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-pill border-2",
                          on ? "border-primary" : "border-input",
                        )}
                      >
                        {on ? <span className="size-2.5 rounded-pill bg-primary" /> : null}
                      </span>
                    </button>
                  ) : (
                    <div className={rowClass}>{text}</div>
                  )}
                  {on ? fields : null}
                </li>
              );
            })}
          </ul>
        </section>
        {start.isError ? <Notice tone="danger">{start.error.message}</Notice> : null}
      </div>

      <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t border-border bg-card px-4 pb-3.5 pt-3 desktop:static desktop:col-span-2 desktop:col-start-4 desktop:row-start-2 desktop:mx-0 desktop:mt-0 desktop:border-0 desktop:bg-transparent desktop:p-0">
        <Button type="submit" block loading={start.isPending || handingOff || (cross && quote.isFetching)} disabled={cross && quoteExpired}>
          {buttonLabel}
        </Button>
        <p className="text-center text-caption text-subtle-foreground">
          Secured by Mboka. Nothing is taken until you approve.
          <br />
          <PoweredBy />
        </p>
      </div>

      <Dialog open={sheet} onOpenChange={setSheet}>
        {sheet ? (
          <DialogContent title="Where are you paying from?" description="Pick the country of your bank or mobile money account.">
            <CountryList options={options} current={option} onPick={choose} />
          </DialogContent>
        ) : null}
      </Dialog>
    </form>
  );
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

  const p = payment.data;
  const currency = p.instructions?.currency ?? link.currency;
  if (p.status === "paid") {
    return (
      <Center mark="ok" title="Payment received">
        {link.businessName} has your payment for {link.title}.
        <dl className="mt-3 rounded-xl border border-border bg-card px-4 py-1.5 text-left">
          <DetailRow label="Paid with">{methodLabel(p.method, currency)}</DetailRow>
          <DetailRow label="Paid to">{link.businessName}</DetailRow>
        </dl>
        <p className="pt-3">You can close this page.</p>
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
  if (needsPhone(p.method)) {
    return (
      <Center mark="spin" title="Check your phone" actions={<>{live}{another}</>}>
        We sent a prompt to{" "}
        {contact.phone ? <strong className="font-mono text-foreground">{contact.phone}</strong> : "your phone"}. Enter your{" "}
        {p.method === "mpesa" ? "M-Pesa" : "mobile money"} PIN to pay.
      </Center>
    );
  }
  if (p.method === "bank_transfer") {
    const wallet = isWalletTransfer(p.method, currency);
    return (
      <div className="flex flex-col gap-3.5" role="status">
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
    <Center mark="spin" title={p.method === "crypto" ? "Confirming your payment" : "Confirming with your bank"} actions={another}>
      This usually takes a few seconds. You can close this page and we’ll still record the payment.
    </Center>
  );
}
