"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/patterns/flow";
import { Amount } from "@/components/ui/Amount";
import { Button } from "@/components/ui/Button";
import ChoicePicker from "@/components/ui/ChoicePicker";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import {
  isLinkReceivingAccount,
  linkFormErrors,
  linkLimits,
  methodLabel,
  methodsForCurrency,
  normalizeAmountInput,
  type LinkAccount,
  type PaymentLink,
} from "@/lib/services/paymentLinks";
import AccountMark from "./AccountMark";
import { CopyLinkButton } from "./CopyLinkButton";
import LinkQr from "./LinkQr";
import { useCreateLink } from "./usePaymentLinks";

type Kind = "reusable" | "one_time";

const KINDS: { value: Kind; label: string; hint: string }[] = [
  { value: "one_time", label: "One payment", hint: "Closes after it’s paid" },
  { value: "reusable", label: "Many payments", hint: "Anyone can pay it, any number of times" },
];

const methodsFor = (currency: string) => methodsForCurrency(currency);

export default function CreatePaymentLinkDialog({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: LinkAccount[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? <CreateForm accounts={accounts} onDone={() => onOpenChange(false)} /> : null}
    </Dialog>
  );
}

/** Why some accounts aren't in the list: links collect on CAD, EUR and GBP rails only. */
export const LINK_ACCOUNTS_HINT =
  "Pick a ready account. Customers can pay with the methods you turn on for that currency.";

function CreateForm({ accounts, onDone }: { accounts: LinkAccount[]; onDone: () => void }) {
  const firstEligible = accounts.find(isLinkReceivingAccount) ?? accounts[0];
  const [accountId, setAccountId] = useState(firstEligible?.accountId ?? "");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<Kind>("one_time");
  const [description, setDescription] = useState("");
  const [amountMode, setAmountMode] = useState<"fixed" | "open">("fixed");
  const [methods, setMethods] = useState<string[]>([]);
  const [allowFx, setAllowFx] = useState(false);
  const [touched, setTouched] = useState(false);
  const [created, setCreated] = useState<PaymentLink | null>(null);

  const account = accounts.find((a) => a.accountId === accountId) ?? null;
  const create = useCreateLink(account?.entityId ?? null);
  const currency = account?.currency ?? "";
  const limits = linkLimits(currency);
  const availableMethods = methodsFor(currency);
  const chosenMethods = methods.filter((m) => availableMethods.includes(m));
  const activeMethods = chosenMethods.length ? chosenMethods : availableMethods;
  const errors = linkFormErrors({ title, amount, currency, amountMode });
  const valid = Boolean(account && isLinkReceivingAccount(account)) && !errors.title && !errors.amount && activeMethods.length > 0;

  if (created) {
    return (
      <DialogContent
        title="Your link is ready"
        description="Share it by email, chat or on an invoice. Payments land in your account."
        footer={<Button onClick={onDone}>Done</Button>}
      >
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted p-4">
          <span className="text-title font-bold">{created.title}</span>
          <Amount value={created.amount} currency={created.currency} size="lg" />
          <span className="break-all font-mono text-body text-muted-foreground">{created.url}</span>
          <CopyLinkButton url={created.url} variant="secondary" />
          <a
            className="text-body font-semibold text-primary"
            href={`https://wa.me/?text=${encodeURIComponent(`${created.title} ${created.url}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Share on WhatsApp
          </a>
          <LinkQr url={created.url} />
        </div>
      </DialogContent>
    );
  }

  const submit = () => {
    setTouched(true);
    const value = normalizeAmountInput(amount);
    if (!valid || !account || (amountMode === "fixed" && !value)) return;
    create.mutate(
      {
        account_id: account.accountId,
        title: title.trim(),
        amount: amountMode === "open" ? null : value,
        amount_mode: amountMode,
        kind,
        description: description.trim() || null,
        methods: activeMethods,
        allow_cross_currency: allowFx,
      },
      { onSuccess: setCreated },
    );
  };

  return (
    <DialogContent
      title="New payment link"
      description="Ask for a payment. Your customer pays with the methods you turn on."
      hideClose={create.isPending}
      footer={
        // H-12: the error sits next to Create link, not below the fold under Note.
        <div className="flex w-full flex-col gap-2">
          {create.isError ? (
            // A long server message scrolls instead of pushing the buttons off screen.
            <div className="max-h-24 overflow-y-auto">
              <Notice tone="danger" role="alert">
                {create.error.message}
              </Notice>
            </div>
          ) : null}
          <div className="flex flex-col-reverse gap-2 desktop:flex-row desktop:justify-end">
            <DialogClose asChild>
              <Button variant="secondary" disabled={create.isPending}>
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={submit} loading={create.isPending} disabled={touched && !valid}>
              Create link
            </Button>
          </div>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {accounts.length > 0 ? (
          <ChoicePicker
            id="payment-link-account"
            label="Paid into"
            title="Choose an account"
            labelStyle="form"
            searchable={accounts.length > 6}
            compactSheet={accounts.length <= 8}
            value={accountId}
            options={accounts.map((a) => ({
              value: a.accountId,
              label: a.label,
              leading: <AccountMark account={a} />,
              description: a.reason ?? undefined,
              disabled: !isLinkReceivingAccount(a),
              keywords: [a.currency, a.network, a.label].filter(Boolean).join(" "),
            }))}
            onChange={setAccountId}
          />
        ) : null}
        <p className="text-caption text-muted-foreground">{LINK_ACCOUNTS_HINT}</p>

        <Field label="What it’s for" error={touched ? errors.title : undefined} hint="Your customer sees this">
          <Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Invoice INV-0042" />
        </Field>

        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 text-label font-bold uppercase tracking-label text-subtle-foreground">Amount</legend>
          <div className="grid grid-cols-1 gap-2 desktop:grid-cols-2">
            {(["fixed", "open"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={amountMode === mode}
                onClick={() => setAmountMode(mode)}
                className={cn(
                  "flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-lg border px-3.5 py-2.5 text-left outline-none focus-visible:shadow-focus",
                  amountMode === mode ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted",
                )}
              >
                <span className="font-display text-body-lg font-semibold">{mode === "fixed" ? "Set amount" : "Customer chooses"}</span>
                <span className="text-caption text-muted-foreground">{mode === "fixed" ? "Everyone pays the same" : "They enter the amount"}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {amountMode === "fixed" ? (
        <Field
          label={`Amount (${currency || "—"})`}
          error={touched ? errors.amount : undefined}
          hint={
            limits ? (
              <>
                From <Amount value={limits.min} currency={currency} size="sm" /> to{" "}
                <Amount value={limits.max} currency={currency} size="sm" />
              </>
            ) : undefined
          }
        >
          <Input value={amount} inputMode="decimal" mono onChange={(e) => setAmount(e.target.value)} placeholder="250.00" />
        </Field>
        ) : null}

        {availableMethods.length > 0 ? (
          <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 p-0 text-label font-bold uppercase tracking-label text-subtle-foreground">Ways to pay</legend>
            {availableMethods.map((method) => {
              const on = activeMethods.includes(method);
              return (
                <label key={method} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3.5">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => {
                      const next = on ? activeMethods.filter((m) => m !== method) : [...activeMethods, method];
                      setMethods(next);
                    }}
                  />
                  <span>{methodLabel(method)}</span>
                </label>
              );
            })}
          </fieldset>
        ) : null}

        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={allowFx} onChange={(e) => setAllowFx(e.target.checked)} />
          <span className="text-body">Let customers pay in another currency you hold</span>
        </label>

        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 text-label font-bold uppercase tracking-label text-subtle-foreground">How many payments</legend>
          <div className="grid grid-cols-1 gap-2 desktop:grid-cols-2">
            {KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                aria-pressed={kind === k.value}
                onClick={() => setKind(k.value)}
                className={cn(
                  "flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-lg border px-3.5 py-2.5 text-left outline-none focus-visible:shadow-focus",
                  kind === k.value ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted",
                )}
              >
                <span className="font-display text-body-lg font-semibold">{k.label}</span>
                <span className="text-caption text-muted-foreground">{k.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <Field label="Note" optional>
          <Input value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} placeholder="Shown on the payment page" />
        </Field>

        {account ? (
          <p className="text-body text-muted-foreground">
            Customers pay with {activeMethods.map(methodLabel).join(", ")}.
          </p>
        ) : null}

      </form>
    </DialogContent>
  );
}
