"use client";

import * as React from "react";
import CoinMark, { isCoinMarkAsset } from "@/components/brand/CoinMark";
import { Flag, Notice } from "@/components/patterns/flow";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import {
  PAY_METHODS,
  accountFieldLabel,
  accountForDestination,
  formatAccount,
  availablePayMethods,
  blockReasonLabel,
  destinationFields,
  destinationGroups,
  destinationLabel,
  duplicateFromError,
  errorInput,
  formatDay,
  nameCheckView,
  recipientError,
  recipientErrorMessage,
  type AccountCheck,
  type PayMethod,
  type Recipient,
  type RecipientType,
} from "@/lib/services/recipients";
import type { SendDestination } from "@/lib/services/unifiedSends";
import { accountBoxError, extraFieldError, type SendExtraField, type SendOptions } from "@/lib/services/unifiedSends";
import { useAddMethod, useCheckAccount, useCreateRecipient } from "./useRecipients";
import { OptionCard, SectionTitle } from "./parts";

const GROUP_PROMPT: Record<PayMethod, string> = {
  bank: "Country of the bank account",
  mobile_money: "Country of the mobile money account",
  stablecoin: "Which stablecoin?",
  interac: "Country",
};

const PROVIDER_LABEL: Record<PayMethod, string> = {
  bank: "Bank or transfer type",
  mobile_money: "Provider",
  stablecoin: "Network",
  interac: "Service",
};

const ACCOUNT_TYPES = [
  { value: "checking", label: "Checking" },
  { value: "savings", label: "Savings" },
];

type Duplicate = { recipientId: string; name: string };
type Blocked = { recipientName: string; reason: string | null; at: string | null };

export type AddRecipientDialogProps = {
  /** Add a method to this recipient instead of creating one (opens on "how to pay"). */
  existing?: Recipient | null;
  /** `/v1/sends/options`: the live destinations and the fields each needs. */
  options: { data: SendOptions | undefined; isPending: boolean; isError: boolean; refetch: () => void };
  onClose: () => void;
  onSaved: (recipient: Recipient, message: string) => void;
  /** Open the recipient an account is already saved under. */
  onOpenRecipient: (recipientId: string) => void;
};

/**
 * Add recipient, in two steps: who they are, then how to pay them (method →
 * country tile → provider → the fields that rail needs). The account is
 * checked against the block list and saved accounts before it's saved.
 */
export default function AddRecipientDialog({ existing, options, onClose, onSaved, onOpenRecipient }: AddRecipientDialogProps) {
  const create = useCreateRecipient();
  const addMethod = useAddMethod();
  const check = useCheckAccount();
  const [step, setStep] = React.useState<1 | 2>(existing ? 2 : 1);
  const [type, setType] = React.useState<RecipientType>("individual");
  const [who, setWho] = React.useState({ name: "", email: "", phone: "" });
  const [method, setMethod] = React.useState<PayMethod | null>(null);
  const [groupKey, setGroupKey] = React.useState<string | null>(null);
  const [destinationId, setDestinationId] = React.useState<string>("");
  const [account, setAccount] = React.useState("");
  const [details, setDetails] = React.useState<Record<string, string>>({});
  const [label, setLabel] = React.useState("");
  const [makeDefault, setMakeDefault] = React.useState(false);
  const [checked, setChecked] = React.useState<AccountCheck | null>(null);
  const [duplicate, setDuplicate] = React.useState<Duplicate | null>(null);
  const [blocked, setBlocked] = React.useState<Blocked | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);

  const name = existing?.name ?? who.name.trim();
  const methods = availablePayMethods(options.data);
  const groups = method ? destinationGroups(options.data, method) : [];
  const group = groups.find((g) => g.key === groupKey) ?? null;
  const destination =
    group?.destinations.length === 1
      ? group.destinations[0]
      : (group?.destinations.find((d) => d.id === destinationId) ?? null);
  const fields = destinationFields(destination);
  const saving = create.isPending || addMethod.isPending;

  const resetAccount = () => {
    setAccount("");
    setDetails({});
    setChecked(null);
    setDuplicate(null);
    setBlocked(null);
    setErrors({});
    setFormError(null);
  };
  const chooseMethod = (m: PayMethod) => {
    setMethod(m);
    const only = destinationGroups(options.data, m);
    setGroupKey(only.length === 1 ? only[0].key : null);
    setDestinationId("");
    resetAccount();
  };
  const chooseGroup = (key: string) => {
    setGroupKey(key);
    setDestinationId("");
    resetAccount();
  };

  const runCheck = () => {
    if (!destination || !account.trim()) return;
    setDuplicate(null);
    setBlocked(null);
    check.mutate(
      { destination_id: destination.id, account: accountForDestination(account, destination), details: cleanDetails(details), name: name || null },
      {
        onSuccess: (result) => {
          setChecked(result);
          if (!result.valid && result.error) {
            const input = errorInput(result.field) ?? "account";
            setErrors((e) => ({ ...e, [fields.some((f) => f.key === input) ? input : "account"]: result.error ?? "" }));
          } else {
            setErrors((e) => {
              const next = { ...e };
              delete next.account;
              return next;
            });
          }
          if (result.blocked) {
            setBlocked({ recipientName: result.blocked.recipient_name, reason: result.blocked.reason ?? null, at: result.blocked.at ?? null });
          }
          if (result.duplicate) setDuplicate({ recipientId: result.duplicate.recipient_id, name: result.duplicate.name });
        },
        // The check is advisory: Save runs the same rules on the server.
        onError: () => setChecked(null),
      },
    );
  };

  const validateStep1 = () => {
    if (!who.name.trim()) {
      setErrors({ name: "Enter their name." });
      return false;
    }
    setErrors({});
    return true;
  };

  const validateMethod = () => {
    const next: Record<string, string> = {};
    if (!destination) {
      setFormError(method ? "Choose where the account is and who provides it." : "Choose how you pay them.");
      return false;
    }
    if (!account.trim()) next.account = `Enter the ${accountFieldLabel(destination).toLowerCase()}.`;
    const boxError = accountBoxError(fields, account);
    if (boxError) next.account = boxError;
    for (const f of fields) {
      const value = details[f.key] ?? "";
      if (!value.trim()) next[f.key] = `Enter the ${f.label.toLowerCase()}.`;
      else {
        const message = extraFieldError(f.key, value, f.country);
        if (message) next[f.key] = message;
      }
    }
    setErrors(next);
    setFormError(null);
    return Object.keys(next).length === 0;
  };

  const handleSaveError = (err: unknown) => {
    const dup = duplicateFromError(err);
    if (dup) {
      setDuplicate({ recipientId: dup.recipientId, name: dup.name });
      return;
    }
    const detail = recipientError(err);
    if (detail?.code === "recipient_blocked") {
      const limit = detail.limit ?? {};
      if (typeof limit.recipient_name === "string") {
        setBlocked({
          recipientName: limit.recipient_name,
          reason: typeof limit.reason === "string" ? limit.reason : null,
          at: typeof limit.blocked_at === "string" ? limit.blocked_at : null,
        });
        return;
      }
    }
    const input = errorInput(detail?.field);
    const known = input && (input === "account" || input === "name" || input === "email" || input === "phone" || fields.some((f) => f.key === input));
    if (detail && known && input) {
      if (input === "name" || input === "email" || input === "phone") {
        if (!existing) setStep(1);
      }
      setErrors({ [input]: detail.message });
    } else {
      setFormError(recipientErrorMessage(err, "Couldn’t save this recipient. Try again."));
    }
  };

  const saveContactOnly = () => {
    if (!validateStep1()) return;
    setFormError(null);
    create.mutate(
      {
        name: who.name.trim(),
        type,
        email: who.email.trim() || null,
        phone: who.phone.trim() || null,
        source: "manual",
        on_duplicate: "error",
      },
      {
        onSuccess: (r) => onSaved(r, `${r.name} saved`),
        onError: handleSaveError,
      },
    );
  };

  const save = () => {
    if (!validateMethod() || !destination) return;
    if (blocked || duplicate) return;
    const base = {
      destination_id: destination.id,
      account: accountForDestination(account, destination),
      details: cleanDetails(details),
      label: label.trim() || null,
      on_duplicate: "error" as const,
    };
    if (existing) {
      addMethod.mutate(
        { recipientId: existing.id, body: { ...base, make_default: makeDefault } },
        { onSuccess: (r) => onSaved(r, `${destinationLabel(destination)} added to ${r.name}`), onError: handleSaveError },
      );
      return;
    }
    create.mutate(
      {
        ...base,
        name: who.name.trim(),
        type,
        email: who.email.trim() || null,
        phone: who.phone.trim() || null,
        country_code: destination.country ?? null,
        source: "manual",
      },
      { onSuccess: (r) => onSaved(r, `${r.name} saved`), onError: handleSaveError },
    );
  };

  const title = existing ? `Add a way to pay ${existing.name}` : step === 1 ? "Add recipient" : `How do you pay ${firstName(name) || "them"}?`;

  const footer =
    step === 1 ? (
      <>
        <Button variant="secondary" onClick={saveContactOnly} loading={create.isPending}>
          Save without a payment method
        </Button>
        <Button onClick={() => validateStep1() && setStep(2)}>Next: how to pay them</Button>
      </>
    ) : (
      <>
        {existing ? (
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
        ) : (
          <Button variant="secondary" onClick={() => setStep(1)}>
            Back
          </Button>
        )}
        <Button onClick={save} loading={saving} disabled={!destination || Boolean(blocked) || Boolean(duplicate)}>
          {existing ? "Add payment method" : "Save recipient"}
        </Button>
      </>
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={title} footer={footer}>
        <div className="flex flex-col gap-5">
          {!existing ? <StepDots step={step} /> : null}
          {step === 1 ? (
            <>
              <div className="flex flex-col gap-2">
                <SectionTitle>Who are you paying?</SectionTitle>
                <div role="group" aria-label="Recipient type" className="grid grid-cols-2 gap-2">
                  <OptionCard
                    title="Individual"
                    desc="Employee, freelancer, family"
                    pressed={type === "individual"}
                    onClick={() => setType("individual")}
                  />
                  <OptionCard title="Business" desc="Supplier, partner" pressed={type === "business"} onClick={() => setType("business")} />
                </div>
              </div>
              <Field label={type === "business" ? "Registered business name" : "Full name"} error={errors.name}>
                <Input
                  value={who.name}
                  onChange={(e) => setWho((w) => ({ ...w, name: e.target.value }))}
                  placeholder={type === "business" ? "Acme Logistics Ltd" : "As on their ID"}
                  autoComplete="off"
                />
              </Field>
              <div className="grid gap-4 desktop:grid-cols-2">
                <Field label="Email" optional hint="For payment receipts" error={errors.email}>
                  <Input type="email" value={who.email} onChange={(e) => setWho((w) => ({ ...w, email: e.target.value }))} autoComplete="off" />
                </Field>
                <Field label="Phone" optional error={errors.phone}>
                  <Input type="tel" mono value={who.phone} onChange={(e) => setWho((w) => ({ ...w, phone: e.target.value }))} autoComplete="off" />
                </Field>
              </div>
            </>
          ) : options.isPending ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading payment methods">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : options.isError || methods.length === 0 ? (
            <EmptyState
              tone="error"
              title={options.isError ? "We couldn’t load payment methods" : "No payment methods are live right now"}
              description={
                existing ? "Try again in a moment." : "Try again in a moment, or go back and save them without a payment method."
              }
              action={
                options.isError ? (
                  <Button variant="secondary" onClick={options.refetch}>
                    Try again
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div role="group" aria-label="Payment method" className="grid gap-2 desktop:grid-cols-2">
                {PAY_METHODS.filter((m) => methods.includes(m.value)).map((m) => (
                  <OptionCard key={m.value} title={m.label} desc={m.desc} pressed={method === m.value} onClick={() => chooseMethod(m.value)} />
                ))}
              </div>
              {method && groups.length > 1 ? (
                <div className="flex flex-col gap-2">
                  <SectionTitle id="add-group-label">{GROUP_PROMPT[method]}</SectionTitle>
                  <div role="radiogroup" aria-labelledby="add-group-label" className="grid grid-cols-2 gap-2 desktop:grid-cols-3">
                    {groups.map((g) => (
                      <button
                        key={g.key}
                        type="button"
                        role="radio"
                        aria-checked={g.key === groupKey}
                        onClick={() => chooseGroup(g.key)}
                        className={cn(
                          "flex min-h-14 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-left outline-none",
                          "transition-[background-color,border-color] duration-150 ease-standard focus-visible:shadow-focus",
                          g.key === groupKey ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted",
                        )}
                      >
                        {g.flagUrl ? (
                          <Flag url={g.flagUrl} className="size-6" />
                        ) : isCoinMarkAsset(g.currency) ? (
                          <CoinMark asset={g.currency} size={24} title={null} />
                        ) : null}
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-body-lg font-semibold text-foreground">{g.label}</span>
                          {method !== "stablecoin" ? <span className="text-caption text-muted-foreground">{g.currency}</span> : null}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {group && group.destinations.length > 1 ? (
                <Field label={PROVIDER_LABEL[method ?? "bank"]}>
                  <Select
                    value={destinationId}
                    onChange={(e) => {
                      setDestinationId(e.target.value);
                      resetAccount();
                    }}
                  >
                    <option value="">Choose…</option>
                    {group.destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {destinationLabel(d)}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
              {destination ? (
                <>
                  {fields.filter((f) => f.lead).map((f) => (
                    <DetailInput key={f.key} field={f} value={details[f.key] ?? ""} error={errors[f.key]} onChange={(v) => setDetails((d) => ({ ...d, [f.key]: v }))} />
                  ))}
                  <Field
                    label={accountFieldLabel(destination)}
                    error={errors.account}
                    hint={savedAsHint(account, destination) ?? checkHint(check.isPending, checked)}
                  >
                    <Input
                      mono
                      value={account}
                      onChange={(e) => {
                        setAccount(e.target.value);
                        setChecked(null);
                        setDuplicate(null);
                        setBlocked(null);
                      }}
                      onBlur={runCheck}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </Field>
                  {fields.filter((f) => !f.lead).map((f) => (
                    <DetailInput key={f.key} field={f} value={details[f.key] ?? ""} error={errors[f.key]} onChange={(v) => setDetails((d) => ({ ...d, [f.key]: v }))} />
                  ))}
                  {blocked ? (
                    <Notice tone="danger" title="This account is blocked">
                      Saved as {blocked.recipientName}, blocked{blocked.at ? ` on ${formatDay(blocked.at)}` : ""} for{" "}
                      {blockReasonLabel(blocked.reason).toLowerCase()}. Ask your account owner to unblock it before paying it.
                    </Notice>
                  ) : null}
                  {duplicate ? (
                    <Notice
                      tone="info"
                      title={`Already saved as ${duplicate.name}`}
                      action={
                        <Button variant="secondary" size="sm" className="min-h-11" onClick={() => onOpenRecipient(duplicate.recipientId)}>
                          Open {duplicate.name}
                        </Button>
                      }
                    >
                      Each account can be saved under one recipient. Open {firstName(duplicate.name)} to pay or edit it.
                    </Notice>
                  ) : null}
                  {destination.method === "stablecoin" ? (
                    <Notice tone="warning" role="note">
                      Wallets have no name check. Send a small test amount first.
                    </Notice>
                  ) : null}
                  <Field label="Label" optional hint="Only your team sees it.">
                    <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Salary account" autoComplete="off" />
                  </Field>
                  {existing && existing.routes.length > 0 ? (
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body-lg text-foreground">
                      <input
                        type="checkbox"
                        className="size-5 accent-primary"
                        checked={makeDefault}
                        onChange={(e) => setMakeDefault(e.target.checked)}
                      />
                      Make this their default way to pay
                    </label>
                  ) : null}
                </>
              ) : null}
            </>
          )}
          {formError ? <Notice tone="danger">{formError}</Notice> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

function cleanDetails(details: Record<string, string>): Record<string, string> | null {
  const out = Object.fromEntries(
    Object.entries(details)
      .map(([k, v]) => [k, k === "sort_code" ? v.replace(/[\s-]/g, "") : v.trim()] as const)
      .filter(([, v]) => v),
  );
  return Object.keys(out).length ? out : null;
}

/** The neutral line under the account box. Never claims a match the API didn't make. */
function checkHint(pending: boolean, checked: AccountCheck | null): string | undefined {
  if (pending) return "Checking the account…";
  if (!checked || !checked.valid) return undefined;
  const view = nameCheckView(checked);
  return view.holder ? `${view.text} · ${view.holder}` : view.text;
}

function DetailInput({
  field,
  value,
  error,
  onChange,
}: {
  field: SendExtraField;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  if (field.key === "account_type" || field.options) {
    const choices = field.options ?? ACCOUNT_TYPES;
    return (
      <Field label={field.label} hint={field.hint} error={error}>
        <Select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {choices.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
    );
  }
  return (
    <Field label={field.label} hint={field.hint} error={error}>
      <Input
        mono={field.lead}
        value={value}
        placeholder={field.placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
    </Field>
  );
}

function StepDots({ step }: { step: 1 | 2 }) {
  return (
    <div className="flex items-center gap-2">
      <span className="sr-only">Step {step} of 2</span>
      {[1, 2].map((n) => (
        <span key={n} aria-hidden className={cn("h-1 flex-1 rounded-pill", n <= step ? "bg-primary" : "bg-muted")} />
      ))}
    </div>
  );
}

/** "Will be saved as +254 110 919 165" when a national-format phone is turned into E.164. */
function savedAsHint(account: string, destination: SendDestination | null): string | undefined {
  const typed = account.trim();
  if (!typed || !destination) return undefined;
  const saved = accountForDestination(typed, destination);
  if (saved === typed) return undefined;
  return `Will be saved as ${formatAccount(saved, "mobile_money", destination.country ?? null)}`;
}
