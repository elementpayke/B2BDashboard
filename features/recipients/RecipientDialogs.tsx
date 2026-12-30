"use client";

import * as React from "react";
import { Button } from "@/components/ui/Button";
import { CodeInput } from "@/components/ui/CodeInput";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { Notice } from "@/components/patterns/flow";
import { ISO_COUNTRIES } from "@/lib/data/isoCountries";
import {
  BLOCK_REASONS,
  accountFieldLabel,
  accountForDestination,
  detailLines,
  formatAccount,
  blockReasonLabel,
  destinationFields,
  errorInput,
  formatDay,
  isMfaChallenge,
  recipientError,
  recipientErrorMessage,
  type BlockReason,
  type Recipient,
  type RecipientRoute,
  type RecipientType,
  type RecipientUpdateInput,
} from "@/lib/services/recipients";
import type { SendDestination } from "@/lib/services/unifiedSends";
import {
  useBlockRecipient,
  useDeleteRecipient,
  useRecipientDetail,
  useRemoveMethod,
  useReplaceMethod,
  useUnblockRecipient,
  useUpdateMethod,
  useUpdateRecipient,
} from "./useRecipients";
import { OptionCard } from "./parts";

type BaseProps = {
  recipient: Recipient;
  onClose: () => void;
  /** Toast text once the change is saved, and the recipient as the API now has it. */
  onDone: (message: string, updated?: Recipient) => void;
};

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return <Notice tone="danger">{message}</Notice>;
}

/**
 * A 2FA code, asked for when the user has 2FA on or the API answers
 * `mfa_required` / `mfa_invalid` (its message is shown as-is).
 */
function MfaCodeField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (code: string) => void;
  error: string | null;
}) {
  const id = React.useId();
  return (
    <div className="flex flex-col gap-1.5">
      <p id={`${id}-label`} className="text-label font-bold uppercase tracking-label text-subtle-foreground">
        6-digit code from your authenticator app
      </p>
      <CodeInput
        label="Authenticator code"
        value={value}
        onChange={onChange}
        invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : `${id}-label`}
        autoFocus
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-caption font-semibold text-destructive-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Edit details
// ---------------------------------------------------------------------------

export function EditRecipientDialog({ recipient, onClose, onDone }: BaseProps) {
  const update = useUpdateRecipient();
  const [type, setType] = React.useState<RecipientType>(recipient.type);
  const [form, setForm] = React.useState({
    name: recipient.name,
    nickname: recipient.nickname ?? "",
    email: recipient.email ?? "",
    phone: recipient.phone ?? "",
    country_code: recipient.country_code ?? "",
    notes: recipient.notes ?? "",
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = () => {
    if (!form.name.trim()) {
      setErrors({ name: "Enter a name." });
      return;
    }
    // Send only what changed; an empty optional field clears it.
    const body: RecipientUpdateInput = {};
    if (type !== recipient.type) body.type = type;
    for (const key of Object.keys(form) as (keyof typeof form)[]) {
      const now = form[key].trim();
      if (now !== (recipient[key] ?? "")) body[key] = now || null;
    }
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    setErrors({});
    setFormError(null);
    update.mutate(
      { recipientId: recipient.id, body },
      {
        onSuccess: (r) => onDone("Changes saved", r),
        onError: (err) => {
          const detail = recipientError(err);
          const input = errorInput(detail?.field);
          if (detail && input && input in form) setErrors({ [input]: detail.message });
          else setFormError(recipientErrorMessage(err, "Couldn’t save the changes. Try again."));
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Edit details"
        description={recipient.name}
        hideDescription
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button onClick={save} loading={update.isPending}>
              Save changes
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div role="group" aria-label="Recipient type" className="grid grid-cols-2 gap-2">
            <OptionCard title="Individual" desc="A person" pressed={type === "individual"} onClick={() => setType("individual")} />
            <OptionCard title="Business" desc="A company" pressed={type === "business"} onClick={() => setType("business")} />
          </div>
          <Field label={type === "business" ? "Business name" : "Full name"} error={errors.name}>
            <Input value={form.name} onChange={set("name")} autoComplete="off" />
          </Field>
          <Field label="Nickname" optional error={errors.nickname}>
            <Input value={form.nickname} onChange={set("nickname")} autoComplete="off" />
          </Field>
          <div className="grid gap-4 desktop:grid-cols-2">
            <Field label="Email" optional error={errors.email}>
              <Input type="email" value={form.email} onChange={set("email")} autoComplete="off" />
            </Field>
            <Field label="Phone" optional error={errors.phone}>
              <Input type="tel" mono value={form.phone} onChange={set("phone")} autoComplete="off" />
            </Field>
          </div>
          <Field label="Country" optional error={errors.country_code}>
            <Select value={form.country_code} onChange={set("country_code")}>
              <option value="">Not set</option>
              {ISO_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Notes" optional hint="Only your team sees these." error={errors.notes}>
            <Textarea value={form.notes} onChange={set("notes")} />
          </Field>
          <p className="text-body text-muted-foreground">
            Account numbers can’t be edited here. To change one, use Replace on that payment method.
          </p>
          <FormError message={formError} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Block / unblock
// ---------------------------------------------------------------------------

export function BlockRecipientDialog({ recipient, onClose, onDone }: BaseProps) {
  const block = useBlockRecipient();
  const [reason, setReason] = React.useState<BlockReason>("suspected_fraud");
  const [note, setNote] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const accounts = recipient.routes.length;

  const confirm = () => {
    setFormError(null);
    block.mutate(
      { recipientId: recipient.id, reason, note: note.trim() || null },
      {
        onSuccess: (r) => onDone(`${recipient.name} blocked`, r),
        onError: (err) => setFormError(recipientErrorMessage(err, "Couldn’t block this recipient. Try again.")),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Block ${recipient.name}?`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirm} loading={block.isPending}>
              Block recipient
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Notice tone="danger" role="note">
            <ul className="flex list-disc flex-col gap-1 pl-5">
              <li>
                Payments to {accounts === 1 ? "their saved account are" : `their ${accounts} saved accounts are`} refused,
                from Send, Payouts and the API.
              </li>
              <li>Saving the same account under another name won’t get around it.</li>
              <li>Past payments stay as they are.</li>
            </ul>
          </Notice>
          <Field label="Reason">
            <Select value={reason} onChange={(e) => setReason(e.target.value as BlockReason)}>
              {BLOCK_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note" optional hint="Only your team sees it.">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <FormError message={formError} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function UnblockRecipientDialog({ recipient, onClose, onDone, mfaEnabled }: BaseProps & { mfaEnabled?: boolean }) {
  const unblock = useUnblockRecipient();
  const [askCode, setAskCode] = React.useState(Boolean(mfaEnabled));
  const [code, setCode] = React.useState("");
  const [codeError, setCodeError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const when = formatDay(recipient.block?.at);

  const confirm = () => {
    if (askCode && code.length !== 6) {
      setCodeError("Enter the 6-digit code.");
      return;
    }
    setCodeError(null);
    setFormError(null);
    unblock.mutate(
      { recipientId: recipient.id, mfaCode: askCode ? code : null },
      {
        onSuccess: (r) => onDone(`${recipient.name} unblocked`, r),
        onError: (err) => {
          if (isMfaChallenge(err)) {
            setAskCode(true);
            setCode("");
            setCodeError(recipientErrorMessage(err, "Enter the 6-digit code."));
          } else {
            setFormError(recipientErrorMessage(err, "Couldn’t unblock this recipient. Try again."));
          }
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Unblock ${recipient.name}?`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button onClick={confirm} loading={unblock.isPending}>
              Unblock
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-body-lg text-muted-foreground">
            Blocked{when ? ` on ${when}` : ""} for “{blockReasonLabel(recipient.block?.reason)}”. You’ll be able to pay them
            again.
          </p>
          {askCode ? <MfaCodeField value={code} onChange={setCode} error={codeError} /> : null}
          <FormError message={formError} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Delete (Undo lives in the screen's toast)
// ---------------------------------------------------------------------------

export function DeleteRecipientDialog({
  recipient,
  onClose,
  onDeleted,
}: Omit<BaseProps, "onDone"> & { onDeleted: (recipient: Recipient) => void }) {
  const remove = useDeleteRecipient();
  const [formError, setFormError] = React.useState<string | null>(null);
  const confirm = () => {
    setFormError(null);
    remove.mutate(recipient.id, {
      onSuccess: () => onDeleted(recipient),
      onError: (err) => setFormError(recipientErrorMessage(err, "Couldn’t delete this recipient. Try again.")),
    });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="sm"
        title={`Delete ${recipient.name}?`}
        description={`They’ll be removed from this list and from Send. Their past payments stay in Transactions under their name.${
          recipient.status === "blocked" ? " Their accounts stay blocked." : ""
        }`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirm} loading={remove.isPending}>
              Delete
            </Button>
          </>
        }
      >
        <FormError message={formError} />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Payment methods: rename, replace, remove
// ---------------------------------------------------------------------------

type MethodProps = BaseProps & { route: RecipientRoute; title: string };

export function RenameMethodDialog({ recipient, route, title, onClose, onDone }: MethodProps) {
  const update = useUpdateMethod();
  const [label, setLabel] = React.useState(route.label ?? "");
  const [formError, setFormError] = React.useState<string | null>(null);
  const save = () => {
    setFormError(null);
    update.mutate(
      { recipientId: recipient.id, methodId: route.route_id, body: { label: label.trim() || null } },
      {
        onSuccess: (r) => onDone("Label saved", r),
        onError: (err) => setFormError(recipientErrorMessage(err, "Couldn’t save the label. Try again.")),
      },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="sm"
        title={`Rename ${title}`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button onClick={save} loading={update.isPending}>
              Save
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Label" hint="Only your team sees it.">
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Salary account" autoComplete="off" />
          </Field>
          <FormError message={formError} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ReplaceMethodDialog({
  recipient,
  route,
  title,
  destination,
  mfaEnabled,
  onClose,
  onDone,
}: MethodProps & { destination: SendDestination | null; mfaEnabled?: boolean }) {
  const replace = useReplaceMethod();
  const fields = destinationFields(destination);
  // The full current account and bank details, so the owner can compare before changing them.
  const detail = useRecipientDetail(recipient.id);
  const current = detail.data?.routes.find((r) => r.route_id === route.route_id) ?? null;
  const currentAccount = current?.account
    ? formatAccount(current.account, route.method_type, route.country_code)
    : null;
  const currentLines = detailLines(current?.details);
  const [account, setAccount] = React.useState("");
  const [details, setDetails] = React.useState<Record<string, string>>({});
  // Start from the saved bank details: usually only the account number changes.
  const prefilled = React.useRef(false);
  React.useEffect(() => {
    if (prefilled.current || !current?.details) return;
    prefilled.current = true;
    const keys = new Set(fields.map((f) => f.key));
    setDetails(Object.fromEntries(Object.entries(current.details).filter(([k]) => keys.has(k))));
  }, [current, fields]);
  const normalized = account.trim() ? accountForDestination(account, destination) : "";
  const preview =
    normalized && normalized !== account.trim()
      ? formatAccount(normalized, route.method_type, route.country_code)
      : null;
  const [askCode, setAskCode] = React.useState(Boolean(mfaEnabled));
  const [code, setCode] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const accountLabel = `New ${accountFieldLabel(destination).toLowerCase()}`;

  const save = () => {
    const next: Record<string, string> = {};
    if (!account.trim()) next.account = "Enter the new account details.";
    else if (current?.account && normalized.replace(/\s+/g, "") === current.account.replace(/\s+/g, ""))
      next.account = "That’s the account already saved. Enter the new one.";
    for (const f of fields) if (!details[f.key]?.trim()) next[f.key] = `Enter the ${f.label.toLowerCase()}.`;
    if (askCode && code.length !== 6) next.mfa_code = "Enter the 6-digit code.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setFormError(null);
    const clean = Object.fromEntries(Object.entries(details).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
    replace.mutate(
      {
        recipientId: recipient.id,
        methodId: route.route_id,
        body: { account: normalized, details: Object.keys(clean).length ? clean : null, mfa_code: askCode ? code : null },
      },
      {
        onSuccess: (r) => onDone("Account details replaced", r),
        onError: (err) => {
          const detail = recipientError(err);
          if (isMfaChallenge(err)) {
            setAskCode(true);
            setCode("");
            setErrors({ mfa_code: detail?.message ?? "Enter the 6-digit code." });
            return;
          }
          const input = errorInput(detail?.field);
          if (detail && input && (input === "account" || fields.some((f) => f.key === input))) {
            setErrors({ [input]: detail.message });
          } else {
            setFormError(recipientErrorMessage(err, "Couldn’t replace the account. Try again."));
          }
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Replace ${title} account`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button onClick={save} loading={replace.isPending}>
              Replace
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Notice tone="warning" role="note" title={`Check this change with ${firstName(recipient.name)} directly`}>
            Requests to change bank details by email or message are a common fraud. Call them on a number you already have.
          </Notice>
          <div className="flex flex-col gap-1.5 rounded-xl bg-muted p-3.5">
            <p className="text-label font-bold uppercase tracking-label text-subtle-foreground">Current {title} account</p>
            <p className="break-all font-mono text-title font-semibold text-foreground" data-testid="current-account">
              {currentAccount ?? route.account_masked}
            </p>
            {current?.holder_name || route.holder_name ? (
              <p className="text-body text-muted-foreground">Name on account: {current?.holder_name ?? route.holder_name}</p>
            ) : null}
            {currentLines.length > 0 ? (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-body">
                {currentLines.map((line) => (
                  <React.Fragment key={line.key}>
                    <dt className="text-muted-foreground">{line.label}</dt>
                    <dd className="min-w-0 break-all font-mono text-foreground">{line.value}</dd>
                  </React.Fragment>
                ))}
              </dl>
            ) : null}
          </div>
          {fields
            .filter((f) => f.lead)
            .map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint} error={errors[f.key]}>
                <Input
                  mono
                  value={details[f.key] ?? ""}
                  placeholder={f.placeholder}
                  onChange={(e) => setDetails((d) => ({ ...d, [f.key]: e.target.value }))}
                  autoComplete="off"
                />
              </Field>
            ))}
          <Field
            label={accountLabel}
            error={errors.account}
            hint={preview ? `Will be saved as ${preview}` : undefined}
          >
            <Input mono value={account} onChange={(e) => setAccount(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
          {fields
            .filter((f) => !f.lead)
            .map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint} error={errors[f.key]}>
                <Input
                  value={details[f.key] ?? ""}
                  placeholder={f.placeholder}
                  onChange={(e) => setDetails((d) => ({ ...d, [f.key]: e.target.value }))}
                  autoComplete="off"
                />
              </Field>
            ))}
          {askCode ? <MfaCodeField value={code} onChange={setCode} error={errors.mfa_code ?? null} /> : null}
          <p className="text-body text-muted-foreground">The old account is archived, not deleted. Past payments still show it.</p>
          <FormError message={formError} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveMethodDialog({ recipient, route, title, onClose, onDone }: MethodProps) {
  const remove = useRemoveMethod();
  const [formError, setFormError] = React.useState<string | null>(null);
  const confirm = () => {
    setFormError(null);
    remove.mutate(
      { recipientId: recipient.id, methodId: route.route_id },
      {
        onSuccess: (r) => onDone(`${title} removed`, r),
        onError: (err) => setFormError(recipientErrorMessage(err, "Couldn’t remove this payment method. Try again.")),
      },
    );
  };
  const only = recipient.routes.length === 1;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="sm"
        title={`Remove ${title}?`}
        description={`${route.account_masked} won’t be offered in Send any more. Past payments still show it.${
          only ? ` ${recipient.name} will have no way to pay until you add one.` : ""
        }`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirm} loading={remove.isPending}>
              Remove
            </Button>
          </>
        }
      >
        <FormError message={formError} />
      </DialogContent>
    </Dialog>
  );
}
