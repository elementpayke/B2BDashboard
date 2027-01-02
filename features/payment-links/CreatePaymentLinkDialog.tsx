"use client";

import { useState, type ReactNode } from "react";
import { DetailRow, Notice, PickList, PickRow, SectionLabel } from "@/components/patterns/flow";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { countryName } from "@/lib/data/isoCountries";
import { cn } from "@/lib/utils";
import {
  EXPIRY_CHOICES,
  expiryIso,
  isLinkReceivingAccount,
  linkFormErrors,
  COLLECT_COUNTRIES,
  isCollect,
  linkLimits,
  methodLabel,
  methodMerchantHint,
  methodsForAccount,
  methodsForCurrency,
  normalizeAmountInput,
  payFromLabel,
  type ExpiryChoice,
  type LinkAccount,
  type PaymentLink,
} from "@/lib/services/paymentLinks";
import AccountMark from "./AccountMark";
import { CopyLinkButton } from "./CopyLinkButton";
import MethodMark from "./MethodMark";
import { onRadioKeyDown } from "./radioKeys";
import ShareBlock from "./ShareBlock";
import { useCreateLink } from "./usePaymentLinks";

type Kind = "reusable" | "one_time";
type Step = 1 | 2 | 3 | 4 | 5;
/** Methods left on, per pay currency. The link's own currency is always a key. */
type Pay = Record<string, string[]>;

const STEP_TITLES: Record<Step, string> = {
  1: "Where should the money go?",
  2: "What is it for?",
  3: "How can customers pay?",
  4: "Check your link",
  5: "Link ready",
};

export default function CreatePaymentLinkDialog({
  open,
  onOpenChange,
  accounts,
  onView,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: LinkAccount[];
  /** Open the new link's detail after it is created. */
  onView?: (linkId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? <CreateFlow accounts={accounts} onDone={() => onOpenChange(false)} onView={onView} /> : null}
    </Dialog>
  );
}

const names = (methods: string[], currency: string) => methods.map((m) => methodLabel(m, currency)).join(", ");

const without = (pay: Pay, currency: string): Pay =>
  Object.fromEntries(Object.entries(pay).filter(([key]) => key !== currency));

function StepBar({ step }: { step: Step }) {
  return (
    <div aria-hidden className="flex gap-1">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={cn("h-1 flex-1 rounded-pill", i <= step ? "bg-primary" : "bg-surface-3")} />
      ))}
    </div>
  );
}

/** Two big radio choices, each with a line saying what it means. */
function OptionCards<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; hint: string }[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-lead font-semibold leading-snug">{label}</span>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            tabIndex={value === o.value ? 0 : -1}
            onKeyDown={onRadioKeyDown}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-lg border px-3 py-2.5 text-left outline-none focus-visible:shadow-focus",
              value === o.value ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted",
            )}
          >
            <span className="font-display text-body-lg font-bold">{o.label}</span>
            <span className="text-caption text-muted-foreground">{o.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A row that turns something on or off. Says why when it can't be turned off. */
function SwitchRow({
  leading,
  title,
  meta,
  checked,
  onToggle,
  nested,
  locked,
}: {
  leading?: ReactNode;
  title: string;
  meta?: ReactNode;
  checked: boolean;
  onToggle: () => void;
  nested?: boolean;
  /** On and can't be turned off (the last way to pay). */
  locked?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-disabled={locked || undefined}
        onClick={locked ? undefined : onToggle}
        className={cn(
          "flex w-full cursor-pointer items-center gap-3.5 px-4 text-left outline-none hover:bg-muted focus-visible:shadow-focus",
          nested ? "min-h-14 py-2 pl-8" : "min-h-18 py-3",
          locked && "cursor-default hover:bg-transparent",
        )}
      >
        {leading ? <span className="flex shrink-0 items-center">{leading}</span> : null}
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-bold leading-snug", nested ? "text-lead" : "text-title")}>{title}</span>
          {meta ? <span className="block text-body-lg leading-snug text-muted-foreground">{meta}</span> : null}
        </span>
        <span
          aria-hidden
          className={cn(
            "flex h-7 w-12 shrink-0 items-center rounded-pill px-1 transition-[background-color] duration-150 ease-standard motion-reduce:transition-none",
            checked ? "justify-end bg-primary" : "justify-start bg-surface-3",
          )}
        >
          <span className="size-5 rounded-pill bg-card shadow-hairline" />
        </span>
      </button>
    </li>
  );
}

function CreateFlow({
  accounts,
  onDone,
  onView,
}: {
  accounts: LinkAccount[];
  onDone: () => void;
  onView?: (linkId: string) => void;
}) {
  const [step, setStep] = useState<Step>(1);
  const [accountId, setAccountId] = useState("");
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"fixed" | "open">("fixed");
  const [amount, setAmount] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [kind, setKind] = useState<Kind>("one_time");
  const [note, setNote] = useState("");
  const [expiry, setExpiry] = useState<ExpiryChoice>("never");
  const [more, setMore] = useState(false);
  const [pay, setPay] = useState<Pay>({});
  const [touched, setTouched] = useState(false);
  const [created, setCreated] = useState<PaymentLink | null>(null);

  const account = accounts.find((a) => a.accountId === accountId) ?? null;
  const create = useCreateLink(account?.entityId ?? null);
  const currency = account?.currency ?? "";
  const limits = linkLimits(currency);

  /** Other currencies the business can take: one ready account each, first one wins. */
  const others = accounts.filter(
    (a, i, all) =>
      isLinkReceivingAccount(a) &&
      a.currency !== currency &&
      methodsForCurrency(a.currency).length > 0 &&
      all.findIndex((b) => b.currency === a.currency && isLinkReceivingAccount(b)) === i,
  );

  const pickAccount = (next: LinkAccount) => {
    if (next.accountId !== accountId) {
      setAccountId(next.accountId);
      setPay({ [next.currency]: methodsForAccount(next, accounts) });
    }
    setStep(2);
  };

  const errors = linkFormErrors({ title, amount, currency, amountMode: mode });
  const minValue = min.trim() ? normalizeAmountInput(min) : null;
  const maxValue = max.trim() ? normalizeAmountInput(max) : null;
  const rangeError =
    mode === "open"
      ? (min.trim() && !minValue) || (max.trim() && !maxValue)
        ? "Enter amounts like 25.00."
        : minValue && maxValue && Number(minValue) > Number(maxValue)
          ? "The lowest amount can’t be more than the highest."
          : undefined
      : undefined;

  const next = () => {
    if (step === 2) {
      setTouched(true);
      if (errors.title || errors.amount || rangeError) return;
    }
    setStep((s) => Math.min(4, s + 1) as Step);
  };

  const toggleMethod = (cur: string, method: string) => {
    setPay((prev) => {
      const live = cur === currency && account ? methodsForAccount(account, accounts) : methodsForCurrency(cur);
      const on = prev[cur] ?? [];
      if (!on.includes(method)) return { ...prev, [cur]: live.filter((m) => m === method || on.includes(m)) };
      const rest = on.filter((m) => m !== method);
      if (rest.length > 0) return { ...prev, [cur]: rest };
      // The link's own currency keeps one way to pay; another currency just turns off.
      return cur === currency ? prev : without(prev, cur);
    });
  };

  const toggleCurrency = (cur: string) => {
    setPay((prev) => (prev[cur] ? without(prev, cur) : { ...prev, [cur]: methodsForCurrency(cur) }));
  };

  const payCurrencies = Object.keys(pay).filter((c) => (pay[c] ?? []).length > 0);
  const otherPay = without(pay, currency);
  const hasOther = Object.keys(otherPay).length > 0;

  const submit = () => {
    if (!account) return;
    const value = mode === "fixed" ? normalizeAmountInput(amount) : null;
    if (mode === "fixed" && !value) return;
    create.mutate(
      {
        account_id: account.accountId,
        title: title.trim(),
        amount: value,
        amount_mode: mode,
        kind,
        description: note.trim() || null,
        methods: pay[currency] ?? methodsForAccount(account, accounts),
        min_amount: mode === "open" ? minValue : null,
        max_amount: mode === "open" ? maxValue : null,
        expires_at: expiryIso(expiry),
        allow_cross_currency: hasOther,
        ...(hasOther ? { pay_methods: otherPay } : {}),
      },
      {
        onSuccess: (link) => {
          setCreated(link);
          setStep(5);
        },
      },
    );
  };

  const back = (
    <Button variant="secondary" disabled={create.isPending} onClick={() => setStep((s) => Math.max(1, s - 1) as Step)}>
      Back
    </Button>
  );
  const edit = (to: Step, what: string) => (
    <button
      type="button"
      onClick={() => setStep(to)}
      aria-label={`Edit ${what}`}
      className="inline-flex min-h-11 cursor-pointer items-center px-1.5 font-display text-body font-bold text-link outline-none focus-visible:shadow-focus"
    >
      Edit
    </button>
  );

  if (step === 5 && created) {
    return (
      <DialogContent
        title={STEP_TITLES[5]}
        description="Send it to your customer. You’ll hear from us when they pay."
        footer={
          <div className="flex w-full flex-col-reverse gap-2 desktop:flex-row desktop:justify-end">
            <Button
              variant="secondary"
              onClick={() => {
                onDone();
                onView?.(created.id);
              }}
            >
              View link
            </Button>
            <CopyLinkButton url={created.url} />
          </div>
        }
      >
        <ShareBlock link={created} preview />
      </DialogContent>
    );
  }

  let body: ReactNode = null;
  let footer: ReactNode = null;

  if (step === 1) {
    body = (
      <>
        <p className="text-body-lg text-muted-foreground">Pick the account this link pays into. Your customer pays in that currency.</p>
        <PickList label="Receiving account">
          {accounts.map((a) => {
            const ok = isLinkReceivingAccount(a);
            return (
              <PickRow
                key={a.accountId}
                leading={<AccountMark account={a} />}
                title={a.label}
                meta={ok ? names(methodsForAccount(a, accounts), a.currency) : (a.reason ?? "This account can’t take payment links yet")}
                wrapMeta={!ok}
                disabled={!ok}
                hint={a.reason ?? undefined}
                selected={a.accountId === accountId}
                trailing={ok ? undefined : <Badge tone="warning">Not ready</Badge>}
                onClick={() => pickAccount(a)}
              />
            );
          })}
        </PickList>
      </>
    );
    footer = (
      <DialogClose asChild>
        <Button variant="secondary">Cancel</Button>
      </DialogClose>
    );
  }

  if (step === 2) {
    body = (
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          next();
        }}
      >
        <Field label="Title" labelStyle="form" error={touched ? errors.title : undefined} hint="Your customer sees this.">
          <Input value={title} maxLength={120} autoComplete="off" placeholder="Invoice 0042" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <OptionCards<"fixed" | "open">
          label="Amount"
          value={mode}
          onChange={setMode}
          options={[
            { value: "fixed", label: "Set amount", hint: "Everyone pays the same" },
            { value: "open", label: "Customer chooses", hint: "They enter the amount" },
          ]}
        />
        {mode === "fixed" ? (
          <Field
            label={`Amount in ${currency}`}
            labelStyle="form"
            error={touched ? errors.amount : undefined}
            hint={
              limits ? (
                <>
                  From <Amount value={limits.min} currency={currency} size="sm" /> to <Amount value={limits.max} currency={currency} size="sm" />
                </>
              ) : undefined
            }
          >
            <Input value={amount} mono inputMode="decimal" placeholder="250.00" onChange={(e) => setAmount(e.target.value)} />
          </Field>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Lowest" labelStyle="form" optional>
                <Input value={min} mono inputMode="decimal" placeholder={limits?.min ?? "1.00"} onChange={(e) => setMin(e.target.value)} />
              </Field>
              <Field label="Highest" labelStyle="form" optional>
                <Input value={max} mono inputMode="decimal" placeholder={limits?.max ?? "100000.00"} onChange={(e) => setMax(e.target.value)} />
              </Field>
            </div>
            {touched && rangeError ? (
              <p role="alert" className="text-body font-semibold text-destructive-text">
                {rangeError}
              </p>
            ) : null}
          </div>
        )}
        <OptionCards<Kind>
          label="How many payments"
          value={kind}
          onChange={setKind}
          options={[
            { value: "one_time", label: "One payment", hint: "Closes after it’s paid" },
            { value: "reusable", label: "Many payments", hint: "Anyone can pay, any number of times" },
          ]}
        />
        <Button type="button" variant="link" aria-expanded={more} className="self-start" onClick={() => setMore((on) => !on)}>
          {more ? "Hide" : "Add"} a note or expiry
        </Button>
        {more ? (
          <>
            <Field label="Note" labelStyle="form" optional>
              <Input value={note} maxLength={500} placeholder="Due on receipt" onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-lead font-semibold leading-snug">Expires</span>
              <div role="radiogroup" aria-label="Expires" className="flex flex-wrap gap-2">
                {EXPIRY_CHOICES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    role="radio"
                    aria-checked={expiry === c.value}
                    tabIndex={expiry === c.value ? 0 : -1}
                    onKeyDown={onRadioKeyDown}
                    onClick={() => setExpiry(c.value)}
                    className={cn(
                      "inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-3.5 text-body-lg font-bold outline-none focus-visible:shadow-focus",
                      expiry === c.value ? "border-primary bg-accent text-accent-foreground" : "border-border bg-card",
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </form>
    );
    footer = (
      <>
        {back}
        <Button onClick={next}>Continue</Button>
      </>
    );
  }

  if (step === 3 && account) {
    const own = pay[currency] ?? [];
    body = (
      <>
        <section className="flex flex-col gap-2.5">
          <SectionLabel>Pay in {currency}</SectionLabel>
          <p className="text-body-lg text-muted-foreground">Paid straight into your {account.label}. Turn off any you don’t want.</p>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {methodsForAccount(account, accounts).map((m) => {
              const on = own.includes(m);
              const last = on && own.length === 1;
              return (
                <SwitchRow
                  key={m}
                  leading={<MethodMark method={m} currency={currency} />}
                  title={methodLabel(m, currency)}
                  meta={last ? "Keep at least one way to pay on" : methodMerchantHint(m, currency)}
                  checked={on}
                  locked={last}
                  onToggle={() => toggleMethod(currency, m)}
                />
              );
            })}
          </ul>
        </section>
        {others.length > 0 ? (
          <section className="flex flex-col gap-2.5">
            <SectionLabel>Other currencies</SectionLabel>
            <p className="text-body-lg text-muted-foreground">
              Let customers pay in a currency you hold. We lock the rate, convert it, and you still receive {currency}.
            </p>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {others.map((a) => {
                const live = methodsForCurrency(a.currency);
                const on = pay[a.currency];
                return [
                  <SwitchRow
                    key={a.currency}
                    leading={<AccountMark account={a} />}
                    title={`Pay in ${a.currency}`}
                    meta={on ? `${on.length} of ${live.length} ways to pay on` : names(live, a.currency)}
                    checked={Boolean(on)}
                    onToggle={() => toggleCurrency(a.currency)}
                  />,
                  ...(on
                    ? live.map((m) => (
                        <SwitchRow
                          key={`${a.currency}-${m}`}
                          nested
                          title={`${methodLabel(m, a.currency)} in ${a.currency}`}
                          checked={on.includes(m)}
                          onToggle={() => toggleMethod(a.currency, m)}
                        />
                      ))
                    : []),
                ];
              })}
            </ul>
          </section>
        ) : null}
      </>
    );
    footer = (
      <>
        {back}
        <Button onClick={next}>Continue</Button>
      </>
    );
  }

  if (step === 4 && account) {
    body = (
      <>
        <section className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4">
          <span className="text-label font-bold uppercase tracking-label text-subtle-foreground">Your customer sees</span>
          <span className="pt-1 text-title font-bold">{title.trim()}</span>
          {mode === "open" ? (
            <span className="text-lead text-muted-foreground">
              They choose the amount
              {minValue ? (
                <>
                  , from <Amount value={minValue} currency={currency} size="sm" />
                </>
              ) : null}
              {maxValue ? (
                <>
                  , up to <Amount value={maxValue} currency={currency} size="sm" />
                </>
              ) : null}
            </span>
          ) : (
            <Amount value={normalizeAmountInput(amount)} currency={currency} size="lg" />
          )}
          {note.trim() ? <span className="text-body-lg text-muted-foreground">{note.trim()}</span> : null}
        </section>
        <dl>
          <DetailRow label="Paid into">
            <span className="inline-flex items-center gap-2">
              <AccountMark account={account} />
              {account.label}
              {edit(1, "account")}
            </span>
          </DetailRow>
          <DetailRow label="Payments">
            {kind === "one_time" ? "One payment" : "Many payments"}
            {edit(2, "payments")}
          </DetailRow>
          <DetailRow label="Expires">
            {EXPIRY_CHOICES.find((c) => c.value === expiry)?.label}
            {edit(2, "expiry")}
          </DetailRow>
          {payCurrencies.map((c) => {
            const direct = pay[c]!.filter((m) => !isCollect(m));
            return direct.length > 0 ? (
              <DetailRow key={c} label={`From ${payFromLabel(c, countryName)} · ${c}`}>
                {names(direct, c)}
                {edit(3, `ways to pay in ${c}`)}
              </DetailRow>
            ) : null;
          })}
          {(pay[currency] ?? []).some(isCollect) ? (
            <DetailRow label={`From ${COLLECT_COUNTRIES.length} African countries`}>
              {names((pay[currency] ?? []).filter(isCollect), currency)}
              {edit(3, "ways to pay from other African countries")}
            </DetailRow>
          ) : null}
        </dl>
        {hasOther ? (
          <Notice tone="info" role="note">
            Customers who pay in another currency see a locked rate. You receive {currency} in your {account.label}.
          </Notice>
        ) : null}
      </>
    );
    footer = (
      <>
        {back}
        <Button onClick={submit} loading={create.isPending}>
          Create link
        </Button>
      </>
    );
  }

  const shown = Math.min(step, 4) as Step;
  return (
    <DialogContent
      size="lg"
      title={STEP_TITLES[shown]}
      description={`Step ${shown} of 4`}
      hideClose={create.isPending}
      footer={
        <div className="flex w-full flex-col gap-2">
          {create.isError ? (
            // The error sits beside Create link; a long server message scrolls instead of pushing the buttons away.
            <div className="max-h-24 overflow-y-auto">
              <Notice tone="danger" role="alert">
                {create.error.message}
              </Notice>
            </div>
          ) : null}
          <div className="flex flex-col-reverse gap-2 desktop:flex-row desktop:justify-end">{footer}</div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <StepBar step={shown} />
        {body}
      </div>
    </DialogContent>
  );
}
