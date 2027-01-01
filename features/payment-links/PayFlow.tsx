"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChoiceChip, DetailRow, Flag, LogoTile, Notice, PickList, PickRow, SearchBox, TickMark } from "@/components/patterns/flow";
import { Amount, formatAmount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import ChoicePicker from "@/components/ui/ChoicePicker";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { QK } from "@/lib/api/queryKeys";
import { dialCodeForIso } from "@/lib/data/dialCodes";
import { cn } from "@/lib/utils";
import {
  COLLECT_BANK_METHOD,
  COLLECT_ID_TYPES,
  COLLECT_METHOD,
  PayError,
  collectIdentityErrors,
  countryFlagUrl,
  isCollect,
  isWalletTransfer,
  linkLimits,
  methodLabel,
  normalizeAmountInput,
  payOptionKey,
  publicPayApi,
  startPayOption,
  type CollectIdentity,
  type PayOption,
  type PublicLink,
  type PublicPayment,
  type PublicQuote,
} from "@/lib/services/paymentLinks";
import { exampleMobileNumber, nationalPart } from "@/lib/services/phone";
import MethodMark from "./MethodMark";
import { amountError, detailErrors, detailNeeds, payChoices, sameMoney, type PayChoice } from "./payChoices";
import { Lone, Merchant, PayShell, PoweredBy, clock, placeName, useNow, type Contact } from "./payParts";
import { onRadioKeyDown } from "./radioKeys";
import { useStartPayment } from "./usePaymentLinks";

type StepId = "method" | "amount" | "details" | "identity" | "confirm";
type Side = "pay" | "receive";

const payFromKey = (linkId: string) => `mboka-pay-from:${linkId}`;

function rememberedPayOption(linkId: string, options: PayOption[], detectedCountry: string | null): PayOption | null {
  try {
    const saved = sessionStorage.getItem(payFromKey(linkId));
    const match = saved ? options.find((o) => payOptionKey(o) === saved) : undefined;
    if (match) return match;
  } catch {
    // Private mode can block sessionStorage; fall through to the detected country.
  }
  return startPayOption(options, detectedCountry);
}

function rememberPayOption(linkId: string, option: PayOption) {
  try {
    sessionStorage.setItem(payFromKey(linkId), payOptionKey(option));
  } catch {
    // Ignore storage failures; the in-memory choice still applies.
  }
}

const STEP_TITLES: Record<Exclude<StepId, "confirm">, string> = {
  method: "Pay with",
  amount: "Amount",
  details: "Your details",
  identity: "ID check",
};

/** The ways to pay a country offers, named once each. */
function methodNames(option: PayOption): string {
  const methods = option.methods.filter((m) => !(m === "momo" && option.methods.includes("mpesa")));
  return Array.from(new Set(methods.map((m) => methodLabel(m, option.currency)))).join(", ");
}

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

/**
 * The payer's side of a payment link. Country first (auto-detected, always
 * changeable), then one step open at a time: how to pay, how much, the details
 * that method needs, and an ID check only where the country requires one.
 */
export default function PayFlow({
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
  const [option, setOption] = useState<PayOption | null>(() => rememberedPayOption(link.id, options, detectedCountry));
  const [sheet, setSheet] = useState(false);
  const choose = (next: PayOption) => {
    rememberPayOption(link.id, next);
    setOption(next);
    setSheet(false);
  };

  if (!option) {
    return (
      <PayShell>
        <Lone link={link}>
          {link.amountMode !== "open" ? <Amount value={link.amount} currency={link.currency} size="hero" /> : null}
          <section className="flex flex-col gap-3">
            <div>
              <h2 id="pay-from-title" className="font-display text-headline font-bold tracking-title">
                Where are you paying from?
              </h2>
              <p className="pt-1 text-body-lg text-muted-foreground">We show the ways to pay for that country.</p>
            </div>
            <CountryList options={options} current={null} onPick={choose} labelledBy="pay-from-title" />
          </section>
        </Lone>
      </PayShell>
    );
  }

  const place = (
    <>
      <Flag url={countryFlagUrl(option.countryCode)} className="size-5" />
      <span className="max-w-32 truncate">{placeName(option)}</span>
    </>
  );
  const multi = options.length > 1;
  return (
    <PayShell
      wide
      aside={
        multi ? (
          <ChoiceChip label="country" onChange={() => setSheet(true)}>
            {place}
          </ChoiceChip>
        ) : (
          <span className="inline-flex min-h-11 items-center gap-1.5 text-body font-bold text-foreground">{place}</span>
        )
      }
    >
      <PaySteps
        key={payOptionKey(option)}
        link={link}
        option={option}
        canChangeCountry={multi}
        onStarted={onStarted}
        navigate={navigate}
      />
      <Dialog open={sheet} onOpenChange={setSheet}>
        {sheet ? (
          <DialogContent title="Where are you paying from?" description="We show the ways to pay for that country.">
            <CountryList options={options} current={option} onPick={choose} />
          </DialogContent>
        ) : null}
      </Dialog>
    </PayShell>
  );
}

/** A value that settles a moment after the payer stops typing. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return settled;
}

function PaySteps({
  link,
  option,
  canChangeCountry,
  onStarted,
  navigate,
}: {
  link: PublicLink;
  option: PayOption;
  canChangeCountry: boolean;
  onStarted: (paymentId: string, contact: Contact) => void;
  navigate: (href: string) => void;
}) {
  const country = option.countryCode ?? "";
  const currency = option.currency;
  const place = placeName(option);
  const dialCode = dialCodeForIso(country);
  const open = link.amountMode === "open";
  const cross = currency !== link.currency;

  // --- ways to pay -------------------------------------------------------------
  const hasMomo = Boolean(country) && option.methods.includes(COLLECT_METHOD);
  const hasBank = Boolean(country) && option.methods.includes(COLLECT_BANK_METHOD);
  const networksQuery = (method: string, enabled: boolean) => ({
    queryKey: [QK.publicLinkCollectNetworks, link.id, country, method],
    queryFn: () => publicPayApi.collectNetworks(link.id, country, method),
    enabled,
    retry: 1,
    staleTime: 5 * 60_000,
  });
  const momo = useQuery(networksQuery(COLLECT_METHOD, hasMomo));
  const banks = useQuery(networksQuery(COLLECT_BANK_METHOD, hasBank));
  const loadingChoices = (hasMomo && momo.isPending) || (hasBank && banks.isPending);
  const choicesFailed = (hasMomo && momo.isError) || (hasBank && banks.isError);
  const choices = payChoices(option, momo.data?.networks ?? null, banks.data ? banks.data.networks.length > 0 : null);

  const [choiceKey, setChoiceKey] = useState<string | null>(null);
  const choice: PayChoice | null =
    choices.find((c) => c.key === choiceKey) ?? (choices.length === 1 && !loadingChoices ? choices[0]! : null);
  const collect = choice ? isCollect(choice.method) : false;
  const needs = choice ? detailNeeds(choice, currency) : null;
  const idAhead = choice ? collect : option.methods.every(isCollect);
  const extraId = (choice?.method === COLLECT_BANK_METHOD ? banks.data : momo.data)?.needsAdditionalId ?? null;

  const steps: Exclude<StepId, "confirm">[] = ["method", ...(open ? (["amount"] as const) : []), "details", ...(idAhead ? (["identity"] as const) : [])];
  const [step, setStep] = useState<StepId>("method");
  const at = step === "confirm" ? steps.length : steps.indexOf(step);

  // --- amount ------------------------------------------------------------------
  const [amount, setAmount] = useState("");
  const [side, setSide] = useState<Side>("pay");
  const typed = open ? normalizeAmountInput(amount) : null;
  const settled = useSettled(typed, 300);
  const estimateMethod = choice?.method ?? option.methods[0] ?? "";
  const estimate = useQuery({
    queryKey: [QK.publicLinkEstimate, link.id, estimateMethod, currency, country, open ? settled : null, open ? side : null],
    queryFn: () =>
      publicPayApi.estimate(link.id, {
        method: estimateMethod,
        pay_currency: currency,
        ...(country ? { country_code: country } : {}),
        ...(open && settled ? { amount: settled, side } : {}),
      }),
    enabled: cross && Boolean(estimateMethod) && (!open || Boolean(settled)),
    retry: false,
    staleTime: 30_000,
  });
  const settling = open && cross && typed !== null && (typed !== settled || estimate.isFetching);
  const est = cross && estimate.data && (!open || (typed !== null && typed === settled)) ? estimate.data : null;
  const limits = { min: link.minAmount ?? linkLimits(link.currency)?.min ?? null, max: link.maxAmount ?? linkLimits(link.currency)?.max ?? null, currency: link.currency };
  const localAmountError = open && !cross ? amountError(amount, limits) : open && !typed ? "Enter an amount like 25.00." : null;
  const estimateError = open && cross && typed !== null && typed === settled && estimate.isError ? estimate.error.message : null;

  const payAmount = cross ? (est?.payAmount ?? null) : open ? (localAmountError ? null : typed) : link.amount;
  const receiveAmount = cross ? (est?.receiveAmount ?? null) : open ? (localAmountError ? null : typed) : link.amount;

  // --- the payer ---------------------------------------------------------------
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bank, setBank] = useState("");
  const [identity, setIdentity] = useState<CollectIdentity>({ dob: "", idType: "national_id", idNumber: "", address: "", additionalId: "" });
  const [touched, setTouched] = useState<Partial<Record<StepId, boolean>>>({});
  const [phoneLeft, setPhoneLeft] = useState(false);
  /** A problem the backend or the network reported, and the field it belongs to. */
  const [failure, setFailure] = useState<{ field: string | null; message: string; locking?: boolean } | null>(null);
  const [locked, setLocked] = useState<PublicQuote | null>(null);

  const bankList = banks.data?.networks ?? [];
  const pickedBank = bank || (bankList.length === 1 ? bankList[0]!.id : "");
  const dErrors = needs ? detailErrors({ needs, dialCode, name, email, phone, bank: pickedBank }) : {};
  const idErrors = collectIdentityErrors(identity, extraId);

  const lock = useMutation({
    mutationFn: (): Promise<PublicQuote> => {
      const method = choice!.method;
      if (isCollect(method)) {
        return publicPayApi.collectQuote(link.id, {
          method,
          country_code: country,
          network_id: method === COLLECT_BANK_METHOD ? pickedBank : choice!.networkId!,
          phone,
          payer: { name: name.trim(), email: email.trim() },
          identity: {
            dob: identity.dob,
            id_type: identity.idType,
            id_number: identity.idNumber.trim(),
            address: identity.address.trim(),
            ...(extraId ? { additional_id_number: identity.additionalId.trim() } : {}),
          },
          ...(open && receiveAmount ? { amount: receiveAmount } : {}),
        });
      }
      return publicPayApi.quote(link.id, { pay_currency: currency, method, ...(open && receiveAmount ? { amount: receiveAmount } : {}) });
    },
  });
  const start = useStartPayment(link.id);
  const { reset: resetStart } = start;

  // Back from the bank can restore this page from the back/forward cache with
  // the hand-off still "in progress"; let the payer start again.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) resetStart();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [resetStart]);

  const now = useNow(Boolean(locked));
  const msLeft = locked ? Date.parse(locked.expires_at) - now : null;
  const lockExpired = msLeft !== null && msLeft <= 0;

  const goTo = (next: StepId) => {
    setFailure(null);
    setLocked(null);
    lock.reset();
    start.reset();
    setStep(next);
  };

  const fail = (error: Error, locking = false) => {
    const field = error instanceof PayError ? error.field : null;
    setLocked(null);
    if (field === "phone" && needs?.phone) {
      setStep("details");
      setFailure({ field, message: error.message });
    } else if (field === "amount" && open) {
      setStep("amount");
      setFailure({ field, message: error.message });
    } else {
      setStep((current) => (current === "confirm" ? steps[steps.length - 1]! : current));
      setFailure({ field: null, message: error.message, locking });
    }
  };

  const begin = (quote: PublicQuote | null) => {
    if (!choice || !needs) return;
    const who: Contact = {
      ...(email.trim() ? { email: email.trim() } : {}),
      ...(needs.phone ? { phone } : {}),
      label: choice.label,
      ...(quote
        ? { payAmount: quote.pay_amount, payCurrency: quote.pay_currency, receiveAmount: quote.receive_amount, receiveCurrency: quote.receive_currency }
        : payAmount
          ? { payAmount, payCurrency: currency, receiveAmount: receiveAmount ?? payAmount, receiveCurrency: link.currency }
          : {}),
    };
    start.mutate(
      {
        method: choice.method,
        payer: {
          name: name.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(needs.phone ? { phone } : {}),
          ...(choice.channel ? { channel: choice.channel } : {}),
        },
        ...(quote ? { quote_id: quote.quote_id } : {}),
        // A collection quote already carries the amount and the country.
        ...(!collect && open && receiveAmount ? { amount: receiveAmount } : {}),
        ...(choice.method === "open_banking" && currency === "EUR" && country ? { country_code: country } : {}),
      },
      {
        onSuccess: (payment: PublicPayment) => {
          // Some ways to pay finish on a hosted page; the payer comes back to this payment.
          if (payment.next === "checkout") navigate(publicPayApi.checkoutHref(link.id, payment.id));
          else onStarted(payment.id, who);
        },
        onError: (error) => fail(error),
      },
    );
  };

  const pay = () => {
    setFailure(null);
    if (!cross && !collect) return begin(null);
    if (locked && !lockExpired) return begin(locked);
    lock.mutate(undefined, {
      onSuccess: (quote) => {
        setLocked(quote);
        // The amount we showed is the amount we locked: nothing new to agree to.
        if (!collect && sameMoney(quote.pay_amount, payAmount)) begin(quote);
        else setStep("confirm");
      },
      onError: (error) => fail(error, true),
    });
  };

  const submit = () => {
    if (step === "confirm") return pay();
    setTouched((t) => ({ ...t, [step]: true }));
    if (step === "method" && !choice) return;
    if (step === "amount" && (localAmountError || (cross && !est))) return;
    if (step === "details" && Object.keys(dErrors).length > 0) return;
    if (step === "identity" && Object.keys(idErrors).length > 0) return;
    const next = steps[steps.indexOf(step) + 1];
    if (next) {
      setFailure(null);
      setStep(next);
    } else pay();
  };

  // --- what the payer reads ----------------------------------------------------
  const last = step === steps[steps.length - 1];
  const busy = lock.isPending || start.isPending || (start.isSuccess && start.data.next === "checkout");
  const shownPay = step === "confirm" && locked ? locked.pay_amount : payAmount;
  const money = (value: string | null) => (value && formatAmount(value) ? `${formatAmount(value)} ${currency}` : null);
  let label = "Continue";
  if (step === "confirm") label = lockExpired ? "Get a new rate" : money(shownPay) ? `Pay ${money(shownPay)}` : "Pay";
  else if (last && choice) {
    if (collect) label = "See what you’ll pay";
    else if (choice.method === "bank_transfer") label = isWalletTransfer(choice.method, currency) ? "Get wallet address" : "Get bank details";
    else if (choice.method === "open_banking") label = "Continue to your bank";
    else if (choice.method === "crypto") label = "Continue to checkout";
    else label = money(payAmount) ? `Pay ${money(payAmount)}` : "Pay";
  }
  const blocked =
    (step === "method" && (!choice || loadingChoices)) || (step === "amount" && settling && !est) || (step === "amount" && Boolean(estimateError));

  const show = <T,>(id: StepId, value: T | undefined) => (touched[id] ? value : undefined);
  const phoneError = failure?.field === "phone" ? failure.message : touched.details || phoneLeft ? dErrors.phone : undefined;
  const amountProblem = failure?.field === "amount" ? failure.message : (estimateError ?? show("amount", localAmountError ?? undefined));

  const confirming = step === "confirm" && locked !== null;
  const breakdown = cross ? (
    <Breakdown
      business={link.businessName}
      linkCurrency={link.currency}
      currency={currency}
      rate={estimate.data?.rate ?? null}
      fee={collect || (!choice && idAhead) ? null : (estimate.data?.fee ?? null)}
      // Once the amount is locked, that is the amount: never the estimate beside it.
      payAmount={confirming ? locked.pay_amount : (est?.payAmount ?? null)}
      receiveAmount={confirming ? locked.receive_amount : (est?.receiveAmount ?? null)}
      feeIncluded={confirming && collect}
      loading={estimate.isFetching && !est && !confirming}
      waiting={open && !typed}
    />
  ) : null;

  const summary: Record<Exclude<StepId, "confirm">, ReactNode> = {
    method: choice ? <b className="font-bold text-foreground">{choice.label}</b> : null,
    amount: payAmount ? <Amount value={payAmount} currency={currency} size="sm" /> : null,
    details: (
      <>
        <b className="font-bold text-foreground">{name.trim()}</b>
        {needs?.phone && phone ? <span className="font-mono"> · {phone}</span> : email.trim() ? ` · ${email.trim()}` : null}
      </>
    ),
    identity: "ID added",
  };

  const body: Record<Exclude<StepId, "confirm">, ReactNode> = {
    method: (
      <>
        {choices.length > 0 ? (
          <ul role="radiogroup" aria-label="Pay with" className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {choices.map((c, index) => {
              const on = c.key === choice?.key;
              return (
                <li key={c.key} role="presentation">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on || (!choice && index === 0) ? 0 : -1}
                    onKeyDown={onRadioKeyDown}
                    onClick={() => {
                      setChoiceKey(c.key);
                      setFailure(null);
                    }}
                    className={cn(
                      "flex min-h-16 w-full cursor-pointer items-center gap-3 px-3.5 py-2 text-left outline-none focus-visible:shadow-focus",
                      on ? "bg-accent" : "hover:bg-muted",
                    )}
                  >
                    {c.logo ? <LogoTile src={c.logo} /> : c.method === COLLECT_METHOD ? <MethodMark method="momo" /> : <MethodMark method={c.method === COLLECT_BANK_METHOD ? "bank_transfer" : c.method} currency={currency} />}
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-title font-bold leading-snug">{c.label}</span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-body-lg leading-snug text-muted-foreground">
                        <Badge dot={false}>{c.speed}</Badge>
                        {c.hint}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={cn("flex size-5 shrink-0 items-center justify-center rounded-pill border-2", on ? "border-primary" : "border-input")}
                    >
                      {on ? <span className="size-2.5 rounded-pill bg-primary" /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {loadingChoices ? (
          <div aria-busy="true" aria-label="Loading ways to pay" className="flex flex-col gap-2">
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
          </div>
        ) : choicesFailed ? (
          <Notice
            tone="warning"
            role="status"
            title={choices.length > 0 ? `We couldn’t load every way to pay from ${place}` : `We couldn’t load the ways to pay from ${place}`}
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (momo.isError) void momo.refetch();
                  if (banks.isError) void banks.refetch();
                }}
              >
                Try again
              </Button>
            }
          >
            {choices.length > 0 ? "You can pay with one of these, or try again to see the rest." : "Check your connection and try again."}
          </Notice>
        ) : choices.length === 0 ? (
          <Notice tone="warning" role="status" title={`Nothing is available from ${place} right now`}>
            {canChangeCountry ? `Pick another country, or ask ${link.businessName} for another way to pay.` : `Ask ${link.businessName} for another way to pay.`}
          </Notice>
        ) : null}
      </>
    ),
    amount: (
      <>
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3.5">
          {cross ? (
            <div role="group" aria-label="Type the amount in" className="flex self-start rounded-pill bg-muted p-0.5">
              {(["pay", "receive"] as const).map((s) => {
                const code = s === "pay" ? currency : link.currency;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={side === s}
                    onClick={() => {
                      if (side === s) return;
                      // Keep the money the same when the payer flips the currency they type in.
                      const other = est ? (s === "pay" ? est.payAmount : est.receiveAmount) : "";
                      setSide(s);
                      setAmount(other);
                      setFailure(null);
                    }}
                    className={cn(
                      "inline-flex min-h-11 min-w-16 cursor-pointer items-center justify-center gap-1.5 rounded-pill px-3.5 font-mono text-body font-bold outline-none focus-visible:shadow-focus",
                      side === s ? "bg-card text-foreground shadow-hairline" : "text-muted-foreground",
                    )}
                  >
                    {s === "pay" ? <Flag url={countryFlagUrl(option.countryCode)} className="size-4" /> : null}
                    {code}
                  </button>
                );
              })}
            </div>
          ) : null}
          <Field
            label={
              <>
                {!cross || side === "pay" ? "You pay" : `${link.businessName} gets`}
                <span className="sr-only"> in {!cross || side === "pay" ? currency : link.currency}</span>
              </>
            }
            error={amountProblem}
            hint={
              limits.min && limits.max ? (
                <>
                  From <Amount value={limits.min} currency={limits.currency} size="sm" /> to <Amount value={limits.max} currency={limits.currency} size="sm" />
                </>
              ) : undefined
            }
          >
            {(control) => (
              <div className="relative">
                <Input
                  {...control}
                  value={amount}
                  mono
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  maxLength={16}
                  className="h-14 pr-20 text-amount font-bold desktop:text-amount"
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setFailure(null);
                  }}
                />
                <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center font-mono text-lead font-bold text-muted-foreground">
                  {!cross || side === "pay" ? currency : link.currency}
                </span>
              </div>
            )}
          </Field>
        </div>
        <div aria-live="polite">{breakdown}</div>
        {cross ? (
          <p className="text-caption leading-body text-subtle-foreground">We lock the rate when you pay. If it moves, we show you first.</p>
        ) : (
          <p className="text-caption leading-body text-subtle-foreground">You pay in {currency}. No conversion, no fee.</p>
        )}
      </>
    ),
    details: needs ? (
      <>
        {needs.bank ? (
          <ChoicePicker
            id="payer-bank"
            label="Your bank"
            labelStyle="form"
            title="Choose your bank"
            placeholder="Choose your bank"
            searchable={bankList.length > 8}
            compactSheet={bankList.length <= 8}
            value={pickedBank}
            options={bankList.map((n) => ({ value: n.id, label: n.name }))}
            onChange={setBank}
            error={show("details", dErrors.bank) ?? null}
          />
        ) : null}
        {needs.phone ? (
          <Field
            label={needs.bank ? "Phone number" : `${choice!.label} number`}
            labelStyle="form"
            hint={needs.bank ? undefined : "We send the prompt to this phone."}
            error={phoneError}
          >
            {(control) =>
              dialCode ? (
                <PhoneInput
                  {...control}
                  dialCode={dialCode}
                  value={phone}
                  placeholder={nationalPart(exampleMobileNumber(dialCode), dialCode)}
                  maxLength={20}
                  onValueChange={(value) => {
                    setPhone(value);
                    if (failure?.field === "phone") setFailure(null);
                  }}
                  onBlur={() => setPhoneLeft(true)}
                />
              ) : (
                <Input {...control} value={phone} mono inputMode="tel" autoComplete="tel" maxLength={20} onChange={(e) => setPhone(e.target.value)} />
              )
            }
          </Field>
        ) : null}
        <Field label="Your name" labelStyle="form" hint={needs.fullName ? "As it appears on your ID." : undefined} error={show("details", dErrors.name)}>
          <Input value={name} autoComplete="name" maxLength={120} onChange={(e) => setName(e.target.value)} />
        </Field>
        {
          <Field
            label={choice!.method === "interac" ? "Email for the Interac request" : "Email for your receipt"}
            labelStyle="form"
            optional={!needs.email}
            hint={needs.email ? undefined : "Leave it empty if you don’t need a receipt."}
            error={show("details", dErrors.email)}
          >
            <Input value={email} type="email" autoComplete="email" inputMode="email" maxLength={254} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        }
      </>
    ) : null,
    identity: (
      <>
        <p className="text-body-lg leading-body text-muted-foreground">
          Payments from {place} need an ID check by our payment partner. We use these details for this payment only and don’t keep them.
        </p>
        <Field label="Date of birth" labelStyle="form" error={show("identity", idErrors.dob)}>
          <Input type="date" value={identity.dob} autoComplete="bday" onChange={(e) => setIdentity({ ...identity, dob: e.target.value })} />
        </Field>
        <ChoicePicker
          id="payer-id-type"
          label="ID type"
          labelStyle="form"
          title="Which ID will you use?"
          value={identity.idType}
          options={COLLECT_ID_TYPES.map((t) => ({ value: t.value, label: t.label }))}
          onChange={(idType) => setIdentity({ ...identity, idType })}
          compactSheet
        />
        <Field label="ID number" labelStyle="form" error={show("identity", idErrors.idNumber)}>
          <Input value={identity.idNumber} mono autoComplete="off" maxLength={40} onChange={(e) => setIdentity({ ...identity, idNumber: e.target.value })} />
        </Field>
        {extraId ? (
          <Field label={extraId.toUpperCase()} labelStyle="form" error={show("identity", idErrors.additionalId)}>
            <Input
              value={identity.additionalId}
              mono
              inputMode="numeric"
              autoComplete="off"
              maxLength={40}
              onChange={(e) => setIdentity({ ...identity, additionalId: e.target.value })}
            />
          </Field>
        ) : null}
        <Field label="Home address" labelStyle="form" error={show("identity", idErrors.address)}>
          <Input value={identity.address} autoComplete="street-address" maxLength={200} onChange={(e) => setIdentity({ ...identity, address: e.target.value })} />
        </Field>
      </>
    ),
  };

  const fixedCard = !open;
  return (
    <form
      className="flex flex-1 flex-col gap-3.5 desktop:grid desktop:flex-none desktop:grid-cols-5 desktop:items-start desktop:gap-x-8 desktop:gap-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) submit();
      }}
    >
      <div className="desktop:col-span-2 desktop:col-start-4 desktop:row-start-1">
        <Merchant link={link} />
      </div>

      {fixedCard ? (
        <section aria-label="Amount due" className="flex flex-col gap-2 rounded-2xl bg-accent p-4 desktop:col-span-2 desktop:col-start-4 desktop:row-start-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-label font-bold uppercase tracking-label text-subtle-foreground">Amount due</span>
            <Amount value={link.amount} currency={link.currency} size="lg" />
          </div>
          {cross ? (
            <>
              {breakdown}
              {estimate.isError ? (
                <Notice
                  tone="danger"
                  title="We couldn’t work out what you pay"
                  action={
                    <Button type="button" variant="secondary" size="sm" className="min-h-11" onClick={() => estimate.refetch()}>
                      Try again
                    </Button>
                  }
                >
                  {estimate.error.message}
                </Notice>
              ) : null}
            </>
          ) : (
            <p className="text-caption leading-body text-subtle-foreground">You pay in {currency}. No conversion, no fee.</p>
          )}
        </section>
      ) : null}

      <div className={cn("flex flex-col gap-2.5 desktop:col-span-3 desktop:col-start-1 desktop:row-start-1", fixedCard ? "desktop:row-span-3" : "desktop:row-span-2")}>
        {steps.map((id, index) => {
          const state = index < at ? "done" : index === at ? "on" : "todo";
          return (
            <StepCard
              key={id}
              number={index + 1}
              title={STEP_TITLES[id]}
              state={state}
              summary={state === "done" ? summary[id] : id === "identity" && state === "todo" ? `Required in ${place}` : null}
              onEdit={busy ? undefined : () => goTo(id)}
            >
              {body[id]}
            </StepCard>
          );
        })}

        {step === "confirm" && locked ? (
          <section aria-label="Check and pay" className="flex flex-col gap-2.5 rounded-2xl border border-primary bg-card p-4">
            <h2 className="font-display text-title font-bold">Check and pay</h2>
            <dl className="rounded-xl bg-muted px-4 py-1.5">
              <DetailRow label="You pay" strong>
                <Amount value={locked.pay_amount} currency={locked.pay_currency} />
              </DetailRow>
              <DetailRow label={`${link.businessName} gets`} strong>
                <Amount value={locked.receive_amount} currency={locked.receive_currency} />
              </DetailRow>
            </dl>
            {lockExpired ? (
              <Notice tone="warning" role="status" title="Rate expired">
                The rate we held for you has run out. Get a new one to continue.
              </Notice>
            ) : (
              <p className="text-body leading-body text-muted-foreground">
                {collect ? "This is the exact amount, with your network’s fee included. " : "The rate moved, so this is the exact amount. "}
                Held for <span className="font-mono">{clock(msLeft ?? 0)}</span>.
              </p>
            )}
          </section>
        ) : null}

        {failure && failure.field === null ? (
          <Notice tone="danger" title={failure.locking ? "We couldn’t work out your exact amount" : "We couldn’t start your payment"}>
            {failure.message}
            {/* Nothing has been asked of the payer's bank or phone before the amount is locked. */}
            {failure.locking ? " You haven’t been charged." : null}
          </Notice>
        ) : null}
      </div>

      <div
        className={cn(
          "sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t border-border bg-card px-4 pb-3.5 pt-3",
          "desktop:static desktop:col-span-2 desktop:col-start-4 desktop:mx-0 desktop:mt-0 desktop:border-0 desktop:bg-transparent desktop:p-0",
          fixedCard ? "desktop:row-start-3" : "desktop:row-start-2",
        )}
      >
        {shownPay ? (
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-label font-bold uppercase tracking-label text-subtle-foreground">You pay</span>
            <Amount value={shownPay} currency={currency} size="lg" />
          </div>
        ) : null}
        <Button type="submit" block loading={busy} disabled={blocked}>
          {label}
        </Button>
        <p className="text-center text-caption text-subtle-foreground">
          Secured by Mboka. Nothing is taken until you approve.
          <br />
          <PoweredBy />
        </p>
      </div>
    </form>
  );
}

/** One numbered step: open, done (a one-line summary and Edit) or still to come. */
function StepCard({
  number,
  title,
  state,
  summary,
  onEdit,
  children,
}: {
  number: number;
  title: string;
  state: "on" | "done" | "todo";
  summary: ReactNode;
  onEdit?: () => void;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      aria-current={state === "on" ? "step" : undefined}
      className={cn("rounded-2xl border bg-card", state === "on" ? "border-primary" : "border-border")}
    >
      <header className="flex min-h-14 items-center gap-3 px-3.5">
        <span
          aria-hidden
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-pill font-display text-body font-bold",
            state === "todo" ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground",
          )}
        >
          {state === "done" ? <TickMark className="size-4" /> : number}
        </span>
        {state === "done" ? <span className="sr-only">Done: </span> : null}
        <h2 className={cn("shrink-0 font-display text-title font-bold", state === "todo" && "text-muted-foreground")}>{title}</h2>
        {summary ? <span className="min-w-0 flex-1 truncate text-right text-body-lg text-muted-foreground">{summary}</span> : <span className="flex-1" />}
        {state === "done" && onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${title.toLowerCase()}`}
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-sm font-display text-body font-bold text-link outline-none focus-visible:shadow-focus"
          >
            Edit
          </button>
        ) : null}
      </header>
      {state === "on" ? <div className="flex flex-col gap-3 px-3.5 pb-3.5">{children}</div> : null}
    </section>
  );
}

/** Rate, fee and both totals. Shown only when the payer's currency isn't the link's. */
function Breakdown({
  business,
  linkCurrency,
  currency,
  rate,
  fee,
  payAmount,
  receiveAmount,
  feeIncluded,
  loading,
  waiting,
}: {
  business: string;
  linkCurrency: string;
  currency: string;
  rate: string | null;
  /** Null when the fee is only known once the payer's details are in. */
  fee: string | null;
  payAmount: string | null;
  receiveAmount: string | null;
  /** The locked amount already has the network's fee in it. */
  feeIncluded?: boolean;
  loading: boolean;
  /** Nothing typed yet. */
  waiting: boolean;
}) {
  if (waiting) {
    return <p className="rounded-xl bg-muted px-4 py-3 text-body-lg leading-body text-muted-foreground">Type an amount to see the rate, the fee and what you pay.</p>;
  }
  if (loading || !payAmount || !receiveAmount) {
    return loading ? (
      <div aria-busy="true" aria-label="Working out what you pay" className="flex flex-col gap-2 rounded-xl bg-muted p-4">
        <Skeleton className="h-4 w-2/3 rounded-sm" />
        <Skeleton className="h-4 w-1/2 rounded-sm" />
        <Skeleton className="h-5 w-3/4 rounded-sm" />
      </div>
    ) : null;
  }
  return (
    <dl aria-label="What you pay" className="rounded-xl bg-muted px-4 py-1.5">
      {rate ? (
        <DetailRow label="Rate">
          <span className="font-mono">
            1 {linkCurrency} = {rate} {currency}
          </span>
        </DetailRow>
      ) : null}
      <DetailRow label="Fee">{feeIncluded ? "Included in what you pay" : fee === null ? "Shown before you pay" : Number(fee) === 0 ? "No fee" : <Amount value={fee} currency={currency} size="sm" />}</DetailRow>
      <DetailRow label="You pay" strong>
        <Amount value={payAmount} currency={currency} />
      </DetailRow>
      <DetailRow label={`${business} gets`} strong>
        <Amount value={receiveAmount} currency={linkCurrency} />
      </DetailRow>
    </dl>
  );
}
