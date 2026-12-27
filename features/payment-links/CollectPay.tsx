"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { DetailRow, Flag, Notice, SectionLabel } from "@/components/patterns/flow";
import { Amount, formatAmount } from "@/components/ui/Amount";
import { Button } from "@/components/ui/Button";
import ChoicePicker from "@/components/ui/ChoicePicker";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { QK } from "@/lib/api/queryKeys";
import {
  COLLECT_ID_TYPES,
  COLLECT_METHOD,
  collectDetailErrors,
  collectIdentityErrors,
  countryFlagUrl,
  normalizeAmountInput,
  publicPayApi,
  type CollectIdentity,
  type PayOption,
  type PublicLink,
  type PublicPayment,
} from "@/lib/services/paymentLinks";
import MethodMark from "./MethodMark";
import { Merchant, PoweredBy, clock, placeName, useNow, type Contact } from "./payParts";
import { useStartPayment } from "./usePaymentLinks";

type Step = "details" | "identity" | "confirm";

/**
 * Paying by mobile money from another African country. Three short steps:
 * network and number, an ID check the collection partner requires, then the
 * exact amount in the payer's currency before the prompt goes to their phone.
 */
export default function CollectPay({
  link,
  option,
  onChangeCountry,
  onStarted,
}: {
  link: PublicLink;
  option: PayOption;
  /** Opens the country sheet; absent when this is the only country. */
  onChangeCountry?: () => void;
  onStarted: (paymentId: string, contact: Contact) => void;
}) {
  const country = option.countryCode ?? "";
  const place = placeName(option);
  const open = link.amountMode === "open";
  const [step, setStep] = useState<Step>("details");
  const [network, setNetwork] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [identity, setIdentity] = useState<CollectIdentity>({ dob: "", idType: "national_id", idNumber: "", address: "", additionalId: "" });
  const [touched, setTouched] = useState<Step | null>(null);

  const networks = useQuery({
    queryKey: [QK.publicLinkCollectNetworks, link.id, country],
    queryFn: () => publicPayApi.collectNetworks(link.id, country),
    enabled: Boolean(country),
    retry: 1,
    staleTime: 5 * 60_000,
  });
  const list = networks.data?.networks ?? [];
  const chosen = network || (list.length === 1 ? list[0]!.id : "");
  const needsExtraId = networks.data?.needsAdditionalId ?? null;

  const typed = open ? normalizeAmountInput(amount) : null;
  const quote = useMutation({
    mutationFn: () =>
      publicPayApi.collectQuote(link.id, {
        country_code: country,
        network_id: chosen,
        phone: phone.trim(),
        payer: { name: name.trim(), email: email.trim() },
        identity: {
          dob: identity.dob,
          id_type: identity.idType,
          id_number: identity.idNumber.trim(),
          address: identity.address.trim(),
          ...(needsExtraId ? { additional_id_number: identity.additionalId.trim() } : {}),
        },
        ...(open && typed ? { amount: typed } : {}),
      }),
    onSuccess: () => setStep("confirm"),
  });
  const start = useStartPayment(link.id);
  const now = useNow(step === "confirm" && Boolean(quote.data));
  const msLeft = quote.data ? Date.parse(quote.data.expires_at) - now : null;
  const expired = msLeft !== null && msLeft <= 0;

  const detailErrors = collectDetailErrors({ network: chosen, name, email, phone });
  const amountError = open && !typed ? "Enter an amount like 25.00." : undefined;
  const idErrors = collectIdentityErrors(identity, needsExtraId);
  const show = <T,>(at: Step, value: T | undefined) => (touched === at ? value : undefined);

  const submit = () => {
    if (step === "details") {
      setTouched("details");
      if (Object.keys(detailErrors).length > 0 || amountError) return;
      setTouched(null);
      setStep("identity");
      return;
    }
    if (step === "identity") {
      setTouched("identity");
      if (Object.keys(idErrors).length > 0) return;
      quote.mutate();
      return;
    }
    if (!quote.data || expired) return;
    const who: Contact = { email: email.trim(), phone: phone.trim() };
    start.mutate(
      { method: COLLECT_METHOD, quote_id: quote.data.quote_id, payer: { name: name.trim(), ...who } },
      { onSuccess: (payment: PublicPayment) => onStarted(payment.id, who) },
    );
  };

  const back = (to: Step) => {
    quote.reset();
    start.reset();
    setTouched(null);
    setStep(to);
  };

  const from = (
    <>
      <span className="text-muted-foreground">Paying from</span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-lead font-bold text-foreground">
        <Flag url={countryFlagUrl(option.countryCode)} className="size-5" />
        <span className="truncate">{place}</span>
      </span>
      {onChangeCountry && step === "details" ? <span className="shrink-0 font-display font-bold text-link">Change</span> : null}
    </>
  );
  const fromClass = "-mx-4 -mb-4 flex min-h-11 items-center gap-2 border-t border-border px-4 text-left text-body-lg";

  const label =
    step === "details"
      ? "Continue"
      : step === "identity"
        ? "See what you’ll pay"
        : quote.data && formatAmount(quote.data.pay_amount)
          ? `Send payment prompt · ${formatAmount(quote.data.pay_amount)} ${quote.data.pay_currency}`
          : "Send payment prompt";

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
        {step === "confirm" && quote.data ? (
          <div className="flex flex-col gap-1">
            <span className="text-label font-bold uppercase tracking-label text-subtle-foreground">You pay</span>
            <Amount value={quote.data.pay_amount} currency={quote.data.pay_currency} size="hero" />
            <p className="text-body leading-body text-muted-foreground">
              {link.businessName} receives <Amount value={quote.data.receive_amount} currency={quote.data.receive_currency} size="sm" />
              <br />
              {expired ? "This rate has run out." : <>Rate held for <span className="font-mono">{clock(msLeft ?? 0)}</span>. No extra fees from Mboka.</>}
            </p>
          </div>
        ) : open ? (
          <Field label={`Amount in ${link.currency}`} labelStyle="form" error={show("details", amountError)}>
            <Input value={amount} mono inputMode="decimal" placeholder="25.00" disabled={step !== "details"} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        ) : (
          <div className="flex flex-col gap-1">
            <Amount value={link.amount} currency={link.currency} size="hero" />
            <p className="text-body text-muted-foreground">
              You’ll see the exact amount in {option.currency} before you pay.
            </p>
          </div>
        )}
        {onChangeCountry && step === "details" ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onChangeCountry}
            className={`${fromClass} w-auto cursor-pointer outline-none hover:bg-muted focus-visible:shadow-focus`}
          >
            {from}
          </button>
        ) : (
          <div className={fromClass}>{from}</div>
        )}
      </section>

      <div className="flex flex-col gap-3.5 desktop:col-span-3 desktop:col-start-1 desktop:row-span-2 desktop:row-start-1">
        {step === "details" ? (
          <section className="flex flex-col gap-2.5">
            <SectionLabel>Pay with</SectionLabel>
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="flex min-h-14 items-center gap-3.5 bg-accent px-3.5 py-2">
                <MethodMark method="momo" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-title font-bold leading-snug">Mobile money</span>
                  <span className="block truncate text-body-lg leading-snug text-muted-foreground">Approve a prompt on your phone</span>
                </span>
              </div>
              <div className="flex flex-col gap-2.5 bg-accent px-3.5 pb-3.5 pt-1">
                {networks.isPending ? (
                  <div aria-busy="true" aria-label="Loading networks">
                    <Skeleton className="h-12 w-full rounded-md" />
                  </div>
                ) : networks.isError || list.length === 0 ? (
                  <Notice
                    tone="warning"
                    role="status"
                    title={`Mobile money isn’t available from ${place} right now`}
                    action={
                      networks.isError ? (
                        <Button type="button" variant="secondary" size="sm" onClick={() => networks.refetch()}>
                          Try again
                        </Button>
                      ) : undefined
                    }
                  >
                    {onChangeCountry ? "Pick another country, or ask for another way to pay." : `Ask ${link.businessName} for another way to pay.`}
                  </Notice>
                ) : (
                  <>
                    <ChoicePicker
                      id="collect-network"
                      label="Mobile money network"
                      labelStyle="form"
                      title="Choose your network"
                      placeholder="Choose your network"
                      value={chosen}
                      options={list.map((n) => ({ value: n.id, label: n.name }))}
                      onChange={setNetwork}
                      compactSheet
                      hint={
                        show("details", detailErrors.network) ? (
                          <span role="alert" className="font-semibold text-destructive-text">
                            {detailErrors.network}
                          </span>
                        ) : undefined
                      }
                    />
                    <Field label="Mobile money number" labelStyle="form" error={show("details", detailErrors.phone)}>
                      <Input value={phone} mono inputMode="tel" autoComplete="tel" maxLength={20} onChange={(e) => setPhone(e.target.value)} />
                    </Field>
                    <Field label="Your name" labelStyle="form" hint="As it appears on your ID." error={show("details", detailErrors.name)}>
                      <Input value={name} autoComplete="name" maxLength={120} onChange={(e) => setName(e.target.value)} />
                    </Field>
                    <Field label="Email for your receipt" labelStyle="form" error={show("details", detailErrors.email)}>
                      <Input value={email} type="email" autoComplete="email" inputMode="email" maxLength={254} onChange={(e) => setEmail(e.target.value)} />
                    </Field>
                  </>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {step === "identity" ? (
          <section className="flex flex-col gap-3">
            <div>
              <h2 className="font-display text-headline font-bold tracking-title">Confirm who’s paying</h2>
              <p className="pt-1 text-body-lg leading-body text-muted-foreground">
                Payments from {place} need an ID check by our payment partner. We use these details for this payment only and don’t keep them.
              </p>
            </div>
            <Field label="Date of birth" labelStyle="form" error={show("identity", idErrors.dob)}>
              <Input type="date" value={identity.dob} autoComplete="bday" onChange={(e) => setIdentity({ ...identity, dob: e.target.value })} />
            </Field>
            <ChoicePicker
              id="collect-id-type"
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
            {needsExtraId ? (
              <Field label={needsExtraId.toUpperCase()} labelStyle="form" error={show("identity", idErrors.additionalId)}>
                <Input value={identity.additionalId} mono inputMode="numeric" autoComplete="off" maxLength={40} onChange={(e) => setIdentity({ ...identity, additionalId: e.target.value })} />
              </Field>
            ) : null}
            <Field label="Home address" labelStyle="form" error={show("identity", idErrors.address)}>
              <Input value={identity.address} autoComplete="street-address" maxLength={200} onChange={(e) => setIdentity({ ...identity, address: e.target.value })} />
            </Field>
            {quote.isError ? <Notice tone="danger">{quote.error.message}</Notice> : null}
            <Button type="button" variant="link" className="self-start" onClick={() => back("details")}>
              Back
            </Button>
          </section>
        ) : null}

        {step === "confirm" && quote.data ? (
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-headline font-bold tracking-title">Check and pay</h2>
            <dl className="rounded-xl border border-border bg-card px-4 py-1.5">
              <DetailRow label="Network">{list.find((n) => n.id === chosen)?.name ?? "Mobile money"}</DetailRow>
              <DetailRow label="Number">
                <span className="font-mono">{phone.trim()}</span>
              </DetailRow>
              <DetailRow label="Name">{name.trim()}</DetailRow>
            </dl>
            {expired ? (
              <Notice
                tone="warning"
                title="Rate expired"
                action={
                  <Button type="button" variant="secondary" size="sm" loading={quote.isPending} onClick={() => quote.mutate()}>
                    Get a new rate
                  </Button>
                }
              >
                The rate we held for you has run out. Get a new one to continue.
              </Notice>
            ) : (
              <Notice tone="neutral" role="note">
                We’ll send a prompt to your phone. Enter your mobile money PIN there to pay.
              </Notice>
            )}
            {start.isError ? <Notice tone="danger">{start.error.message}</Notice> : null}
            <Button type="button" variant="link" className="self-start" onClick={() => back("details")}>
              Change details
            </Button>
          </section>
        ) : null}
      </div>

      <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t border-border bg-card px-4 pb-3.5 pt-3 desktop:static desktop:col-span-2 desktop:col-start-4 desktop:row-start-2 desktop:mx-0 desktop:mt-0 desktop:border-0 desktop:bg-transparent desktop:p-0">
        <Button
          type="submit"
          block
          loading={quote.isPending || start.isPending}
          disabled={(step === "details" && (networks.isPending || list.length === 0)) || (step === "confirm" && expired)}
        >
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
