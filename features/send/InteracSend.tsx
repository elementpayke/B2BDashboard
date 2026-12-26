"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Amount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import ChoicePicker from "@/components/ui/ChoicePicker";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { DetailRow, Notice, StepHeading } from "@/components/patterns/flow";
import { QK } from "@/lib/api/queryKeys";
import { newIdempotencyKey } from "@/lib/services/orders";
import {
  EMPTY_INTERAC_FORM,
  interacAmountError,
  interacAvailability,
  interacFieldFromApi,
  interacFormErrors,
  interacMax,
  interacQuoteRequest,
  interacStatusBadge,
  type InteracField,
  type InteracForm,
} from "@/lib/services/interacSend";
import {
  failureMessage,
  isFinalSend,
  isQuoteExpired,
  refundText,
  sendApiError,
  sendErrorMessage,
  sendPollIntervalMs,
  unifiedSendsApi,
  type SendQuote,
  type UnifiedSend,
} from "@/lib/services/unifiedSends";

type Step = "details" | "amount" | "review" | "status";

export type InteracSendProps = {
  /** Back to the method list. */
  onBack: () => void;
  onClose: () => void;
  onViewTransactions?: () => void;
  onContactSupport?: () => void;
};

const FIELDS: { key: InteracField; label: string; hint?: string; placeholder?: string; type?: string }[] = [
  { key: "name", label: "Recipient’s full name", placeholder: "As their bank has it" },
  { key: "email", label: "Recipient’s email", type: "email", placeholder: "jane@example.ca", hint: "Interac emails them a link to deposit the money." },
  { key: "question", label: "Security question", placeholder: "e.g. Where did we first meet?" },
  {
    key: "answer",
    label: "Answer",
    hint: "Tell the recipient the answer another way, never in the same email. You won’t be able to see it again.",
  },
  { key: "street", label: "Street address" },
  { key: "city", label: "City" },
  { key: "postalCode", label: "Postal code", placeholder: "M5X 1A9" },
];

/**
 * Interac e-Transfer to an email address, paid from a CAD account. Self-contained:
 * reads `/v1/sends/options`, quotes, confirms with an Idempotency-Key and
 * polls the send until it is final.
 */
export default function InteracSend({ onBack, onClose, onViewTransactions, onContactSupport }: InteracSendProps) {
  const queryClient = useQueryClient();
  const [step, setStep] = React.useState<Step>("details");
  const [form, setForm] = React.useState<InteracForm>(EMPTY_INTERAC_FORM);
  const [touched, setTouched] = React.useState(false);
  const [apiErrors, setApiErrors] = React.useState<Partial<Record<InteracField | "amount", string>>>({});
  const [sourceId, setSourceId] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [quote, setQuote] = React.useState<SendQuote | null>(null);
  const [sendId, setSendId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const options = useQuery({ queryKey: [QK.sendOptions], queryFn: unifiedSendsApi.options });
  const found = interacAvailability(options.data);
  const sources = found.state === "live" ? found.sources : [];
  const source = sources.find((s) => s.account_id === sourceId) ?? sources[0] ?? null;
  const max = interacMax(found.state === "live" ? found.destination : null);

  const formErrors = interacFormErrors(form);
  const fieldError = (key: InteracField) => apiErrors[key] || (touched ? formErrors[key] : undefined);
  const amountError = apiErrors.amount || interacAmountError(amount, max, source?.available);

  const set = (key: InteracField) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setApiErrors((errs) => ({ ...errs, [key]: undefined }));
  };

  const quoteMutation = useMutation({
    mutationFn: () =>
      unifiedSendsApi.quote(
        interacQuoteRequest(form, { sourceAccountId: source?.account_id ?? "", amount, reference }),
      ),
    onSuccess: (q) => {
      setQuote(q);
      setNotice(null);
      setStep("review");
    },
    onError: (err) => {
      const detail = sendApiError(err);
      const field = interacFieldFromApi(detail?.field);
      if (field && detail) {
        setApiErrors({ [field]: detail.message });
        if (field !== "amount") setStep("details");
      }
    },
  });

  // One key per quote: a retry of the same confirm can never pay twice.
  const confirmKey = React.useMemo(() => (quote ? newIdempotencyKey() : ""), [quote]);
  const confirmMutation = useMutation({
    mutationFn: () => unifiedSendsApi.confirm(quote?.quote_id ?? "", confirmKey),
    onSuccess: (sent) => {
      queryClient.setQueryData([QK.unifiedSend, sent.send_id], sent);
      for (const root of [QK.transactions, QK.transactionsPage, QK.dashboardSummary, QK.dashboardBootstrap, QK.sendOptions]) {
        queryClient.invalidateQueries({ queryKey: [root] });
      }
      setSendId(sent.send_id);
      setStep("status");
    },
    onError: (err) => {
      if (isQuoteExpired(err)) {
        setQuote(null);
        setNotice("The price expired. Continue again for a new one.");
        setStep("amount");
      }
    },
  });

  const attempt = React.useRef(0);
  const sendQuery = useQuery({
    queryKey: [QK.unifiedSend, sendId],
    queryFn: () => unifiedSendsApi.get(sendId as string),
    enabled: Boolean(sendId),
    refetchInterval: (q) => {
      attempt.current += 1;
      return sendPollIntervalMs(q.state.data as UnifiedSend | undefined, attempt.current);
    },
  });
  const send = sendQuery.data ?? null;
  const final = isFinalSend(send);
  React.useEffect(() => {
    if (final) queryClient.invalidateQueries({ queryKey: [QK.dashboardBootstrap] });
  }, [final, queryClient]);

  // ---- loading / error / empty --------------------------------------------
  if (step !== "status") {
    if (options.isLoading) {
      return (
        <div data-slot="interac-send" className="flex flex-col gap-4" role="status" aria-label="Loading Interac">
          <StepHeading title="Interac e-Transfer" onBack={onBack} />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      );
    }
    if (options.isError) {
      return (
        <div data-slot="interac-send" className="flex flex-col gap-4">
          <StepHeading title="Interac e-Transfer" onBack={onBack} />
          <EmptyState
            tone="error"
            title="Couldn’t load Interac"
            description={sendErrorMessage(options.error, "Please try again.")}
            action={
              <Button variant="secondary" onClick={() => options.refetch()}>
                Try again
              </Button>
            }
          />
        </div>
      );
    }
    if (found.state !== "live") {
      return (
        <div data-slot="interac-send" className="flex flex-col gap-4">
          <StepHeading title="Interac e-Transfer" onBack={onBack} />
          <EmptyState
            title={found.state === "no_cad_account" ? "You need a CAD account" : "Interac isn’t available right now"}
            description={
              found.state === "no_cad_account"
                ? "Interac e-Transfers are paid from a Canadian dollar balance. Open a CAD account under Accounts, then come back."
                : "Please try again later, or contact support."
            }
            action={
              <Button variant="secondary" onClick={onBack}>
                Choose another method
              </Button>
            }
          />
        </div>
      );
    }
  }

  // ---- steps ----------------------------------------------------------------
  if (step === "details") {
    const ready = Object.keys(formErrors).length === 0;
    return (
      <form
        data-slot="interac-send"
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (ready) setStep("amount");
        }}
      >
        <StepHeading
          title="Who gets it?"
          sub="Interac e-Transfer to an email, in CAD. The recipient deposits it into their Canadian bank."
          onBack={onBack}
        />
        {FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint} error={fieldError(f.key)}>
            <Input
              className="h-14"
              type={f.type ?? "text"}
              value={form[f.key]}
              onChange={set(f.key)}
              placeholder={f.placeholder}
              autoComplete="off"
              spellCheck={false}
              maxLength={f.key === "question" ? 256 : f.key === "answer" ? 128 : undefined}
            />
          </Field>
        ))}
        <div className="flex justify-center">
          <Button type="submit" className="rounded-pill px-8">
            Continue
          </Button>
        </div>
      </form>
    );
  }

  if (step === "amount") {
    const canQuote = Boolean(amount.trim()) && !amountError && Boolean(source);
    const unlinkedError =
      quoteMutation.isError && !interacFieldFromApi(sendApiError(quoteMutation.error)?.field)
        ? sendErrorMessage(quoteMutation.error, "Couldn’t get a price. Please try again.")
        : null;
    return (
      <div data-slot="interac-send" className="flex flex-col gap-4">
        <StepHeading title="How much?" sub={`To ${form.name.trim()} · ${form.email.trim()}`} onBack={() => setStep("details")} />
        {sources.length > 1 ? (
          <ChoicePicker
            id="interac-source"
            label="Pay from"
            title="Choose a CAD account"
            value={source?.account_id ?? ""}
            options={sources.map((s) => ({ value: s.account_id, label: s.label }))}
            onChange={setSourceId}
          />
        ) : null}
        <p className="text-body text-muted-foreground">
          Available in {source?.label ?? "your CAD account"}:{" "}
          <Amount value={source?.available ?? null} currency="CAD" size="sm" />
        </p>
        <Field
          label="Amount (CAD)"
          error={amountError || undefined}
          hint={
            <>
              Up to <Amount value={max} currency="CAD" size="sm" /> per Interac transfer.
            </>
          }
        >
          <Input
            mono
            className="h-14"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setApiErrors((errs) => ({ ...errs, amount: undefined }));
            }}
            placeholder="0.00"
            inputMode="decimal"
            autoComplete="off"
          />
        </Field>
        <Field label="Reference (optional)" hint="A short note, like an invoice number.">
          <Input className="h-14" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={140} autoComplete="off" />
        </Field>
        {notice ? <Notice tone="warning">{notice}</Notice> : null}
        {unlinkedError ? <Notice tone="danger">{unlinkedError}</Notice> : null}
        <div className="flex justify-center">
          <Button
            className="rounded-pill px-8"
            disabled={!canQuote}
            loading={quoteMutation.isPending}
            onClick={() => quoteMutation.mutate()}
          >
            {quoteMutation.isPending ? "Getting quote…" : "Continue"}
          </Button>
        </div>
      </div>
    );
  }

  if (step === "review" && quote) {
    return (
      <div data-slot="interac-send" className="flex flex-col gap-4">
        <StepHeading title="Check and send" centered />
        <section aria-label="Payment summary" className="rounded-3xl border border-border bg-card px-5 py-2">
          <dl className="divide-y divide-border">
            <DetailRow label="To">
              <strong className="block font-semibold">{form.name.trim()}</strong>
              <span className="block break-all font-mono text-muted-foreground">{form.email.trim()}</span>
            </DetailRow>
            <DetailRow label="Method">Interac e-Transfer</DetailRow>
            <DetailRow label="Security question">
              <span className="break-words">{form.question.trim()}</span>
            </DetailRow>
            <DetailRow label="You send">
              <Amount value={quote.send_amount.value} currency={quote.send_amount.currency} size="sm" />
            </DetailRow>
            <DetailRow label="Fee">
              <Amount value={quote.fee.value} currency={quote.fee.currency} size="sm" />
            </DetailRow>
            <DetailRow label="They get">
              <Amount value={quote.receive_amount.value} currency={quote.receive_amount.currency} size="sm" />
            </DetailRow>
            {reference.trim() ? <DetailRow label="Reference">{reference.trim()}</DetailRow> : null}
            <DetailRow label="Total debit" strong>
              <Amount value={quote.total_debit.value} currency={quote.total_debit.currency} size="sm" />
            </DetailRow>
          </dl>
        </section>
        <Notice tone="info" role="note">
          Interac emails {form.email.trim()} a link to deposit the money. They’ll need the answer to your
          security question.
        </Notice>
        {confirmMutation.isError && !isQuoteExpired(confirmMutation.error) ? (
          <Notice tone="danger">{sendErrorMessage(confirmMutation.error, "Couldn’t send. Please try again.")}</Notice>
        ) : null}
        <div className="flex justify-center gap-2.5">
          <Button variant="secondary" className="rounded-pill px-5" onClick={() => setStep("amount")}>
            <span aria-hidden>←</span> Back
          </Button>
          <Button className="rounded-pill px-7" loading={confirmMutation.isPending} onClick={() => confirmMutation.mutate()}>
            Send
          </Button>
        </div>
      </div>
    );
  }

  // ---- status -----------------------------------------------------------------
  const badge = interacStatusBadge(send?.status ?? "sending");
  const failure = failureMessage(send);
  const refund = refundText(send);
  return (
    <div data-slot="interac-send" className="flex flex-col gap-4">
      <StepHeading
        title={
          send?.status === "delivered"
            ? "Interac e-Transfer sent"
            : send?.status === "failed" || send?.status === "refunded"
              ? "Payment not sent"
              : "Sending your Interac e-Transfer"
        }
        centered
      />
      <div className="flex justify-center">
        <Badge tone={badge.tone} role="status">
          {badge.label}
        </Badge>
      </div>
      {sendQuery.isError && !send ? (
        <EmptyState
          tone="error"
          title="Couldn’t load the payment status"
          description="Your payment was submitted. Check Transactions for the latest status."
          action={
            <Button variant="secondary" onClick={() => sendQuery.refetch()}>
              Try again
            </Button>
          }
        />
      ) : null}
      <section aria-label="Payment details" className="rounded-3xl border border-border bg-card px-5 py-2">
        <dl className="divide-y divide-border">
          <DetailRow label="To">
            <strong className="block font-semibold">{send?.recipient_name ?? form.name.trim()}</strong>
            <span className="block break-all font-mono text-muted-foreground">
              {send?.recipient_account_masked ?? form.email.trim()}
            </span>
          </DetailRow>
          <DetailRow label="They get">
            <Amount
              value={send?.receive_amount.value ?? quote?.receive_amount.value ?? null}
              currency="CAD"
              size="sm"
            />
          </DetailRow>
          <DetailRow label="Total debit" strong>
            <Amount value={send?.total_debit.value ?? quote?.total_debit.value ?? null} currency="CAD" size="sm" />
          </DetailRow>
          {send?.provider_reference ? (
            <DetailRow label="Reference">
              <span className="font-mono">{send.provider_reference}</span>
            </DetailRow>
          ) : null}
        </dl>
      </section>
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
      {refund ? <Notice tone="info" role="status">{`${refund} is back in your account.`}</Notice> : null}
      {!final && send ? (
        <p className="text-center text-body text-muted-foreground">
          You can close this. We’ll email you when it’s sent or if it fails.
        </p>
      ) : null}
      <div className="flex flex-wrap justify-center gap-2.5">
        {failure && onContactSupport ? (
          <Button variant="secondary" className="rounded-pill px-5" onClick={onContactSupport}>
            Get help
          </Button>
        ) : null}
        {onViewTransactions ? (
          <Button variant="secondary" className="rounded-pill px-5" onClick={onViewTransactions}>
            View transactions
          </Button>
        ) : null}
        <Button className="rounded-pill px-7" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
