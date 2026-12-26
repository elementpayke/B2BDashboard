"use client";

import * as React from "react";
import MbokaLogo from "@/components/brand/MbokaLogo";
import { Amount, formatAmount } from "@/components/ui/Amount";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import ChoicePicker, { type ChoicePickerOption } from "@/components/ui/ChoicePicker";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import {
  applySameAmount,
  checkPerson,
  countryFromPhone,
  currencyOptionsFor,
  destinationKind,
  emptyPerson,
  fixQueue,
  isBlankPerson,
  itemStatusView,
  mobileNetworksFor,
  networkOptionsFor,
  payoutCountries,
  peopleFromCsv,
  runProgress,
  sampleCsv,
  WALLET_CHAINS,
  type Issue,
  type Person,
  type Run,
  type RunPreview,
} from "@/lib/services/sendToMany";
import { cn } from "@/lib/utils";
import { clearDraft, saveDraft } from "./draft";
import type { FundingSource } from "./sources";
import { CurrencyMark, OperatorMark, SourceMark } from "./marks";
import { useRun, useSendToMany } from "./usePayoutRuns";

/** More fixes than this open the table instead of one-at-a-time. */
export const ONE_BY_ONE_LIMIT = 5;

type Step = "add" | "people" | "fix" | "table" | "amount" | "check" | "sending";
const STEP_NO: Record<Step, number> = { add: 1, people: 2, fix: 2, table: 2, amount: 3, check: 4, sending: 5 };
const TOTAL_STEPS = 5;

export type SendToManyFlowProps = {
  sources: FundingSource[];
  initialSource: FundingSource | null;
  scopeId?: string | number | null;
  initialLabel?: string;
  initialPeople?: Person[];
  onClose: () => void;
  /** After sending: open the run in the Payouts screen. */
  onFollow: (run: Run, source: FundingSource) => void;
};

function defaultLabel(): string {
  return `Payment ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  );
}

function downloadText(textBody: string, filename: string) {
  const url = URL.createObjectURL(new Blob([textBody], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SendToManyFlow({
  sources,
  initialSource,
  scopeId,
  initialLabel,
  initialPeople,
  onClose,
  onFollow,
}: SendToManyFlowProps) {
  const [step, setStep] = React.useState<Step>(initialPeople?.length ? "people" : "add");
  const [people, setPeople] = React.useState<Person[]>(initialPeople ?? []);
  const [label, setLabel] = React.useState(initialLabel || defaultLabel());
  const [source, setSource] = React.useState<FundingSource | null>(initialSource);
  const [sameAmount, setSameAmount] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [ack, setAck] = React.useState(false);
  const [runId, setRunId] = React.useState<string | null>(null);
  const flow = useSendToMany(source);
  const run = useRun(source, runId);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      // Blank rows (nothing typed) never make a draft on their own.
      const filled = people.filter((p) => !isBlankPerson(p));
      if (filled.length && !runId) saveDraft(scopeId, { label, people: filled });
    }, 400);
    return () => window.clearTimeout(t);
  }, [people, label, scopeId, runId]);

  const toFix = fixQueue(people);
  const ready = people.filter((p) => !toFix.includes(p));
  const payPeople = sameAmount && source ? applySameAmount(ready, sameAmount, source.currency) : ready;

  // Price the payment whenever the account or amounts change on the amount step.
  const { mutate: runPreview } = flow.preview;
  const pricingKey = `${source?.accountId}|${sameAmount}|${payPeople.length}`;
  React.useEffect(() => {
    if (step !== "amount" || !source || !payPeople.length) return;
    if (sameAmount !== null && !(Number(sameAmount) > 0)) return;
    runPreview({ label, people: payPeople });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pricingKey captures what matters
  }, [step, pricingKey]);

  const update = (id: string, patch: Partial<Person>) =>
    setPeople((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const addPeople = (incoming: Person[], from: string, ignored: string[] = []) => {
    if (!incoming.length) {
      setNotice(`No people found in ${from}.`);
      return;
    }
    setPeople((prev) => [...prev.filter((p) => p.name || p.destination), ...incoming]);
    setNotice(
      `Added ${incoming.length} ${incoming.length === 1 ? "person" : "people"} from ${from}.` +
        (ignored.length ? ` Ignored columns: ${ignored.join(", ")}.` : ""),
    );
    setStep("people");
  };

  // Leaving the table drops rows nobody typed into.
  const leaveTable = (next: "people" | "amount") => {
    const filled = people.filter((p) => !isBlankPerson(p));
    setPeople(filled);
    setStep(next === "people" && !filled.length ? "add" : next);
  };

  const close = () => {
    if (runId) clearDraft(scopeId);
    onClose();
  };

  const send = () => {
    const preview = flow.preview.data;
    if (!preview || !source) return;
    flow.confirm.mutate(preview.token, {
      onSuccess: (r) => {
        clearDraft(scopeId);
        setRunId(r.id);
        setStep("sending");
      },
    });
  };

  // Each step opens at the top (the overlay keeps its scroll otherwise).
  const shellRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    shellRef.current?.scrollTo?.({ top: 0 });
  }, [step]);

  const stepNo = STEP_NO[step];
  const back: Partial<Record<Step, Step>> = { people: "add", fix: "people", table: "people", amount: "people", check: "amount" };

  return (
    <div
      ref={shellRef}
      data-slot="send-to-many"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stm-title"
      className="fixed inset-0 z-100 flex flex-col overflow-y-auto bg-background font-body text-foreground"
    >
      <header className="flex items-center justify-between px-3 py-2.5 desktop:px-6 desktop:py-4">
        <MbokaLogo size={28} />
        <span className="text-dense font-semibold text-muted-foreground">
          Step {stepNo} of {TOTAL_STEPS}
        </span>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="flex size-11 cursor-pointer items-center justify-center rounded-pill bg-muted text-foreground outline-none focus-visible:shadow-focus"
        >
          <span aria-hidden>✕</span>
        </button>
      </header>
      <div
        role="progressbar"
        aria-label="Send progress"
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
        aria-valuenow={stepNo}
        className="h-0.75 shrink-0 bg-muted"
      >
        <div className={cn("h-full bg-primary transition-[width] duration-250 ease-standard", WIDTH[stepNo])} />
      </div>

      <main className={cn("mx-auto flex w-full flex-col gap-5 px-4 pb-12 pt-6 desktop:pt-10", step === "table" ? "max-w-220" : "max-w-130")}>
        {back[step] && step !== "sending" ? (
          <button
            type="button"
            onClick={() => (step === "table" ? leaveTable("people") : setStep(back[step]!))}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 self-start font-display text-body-lg font-bold text-link outline-none focus-visible:shadow-focus"
          >
            <span aria-hidden>←</span> Back
          </button>
        ) : null}

        {step === "add" ? (
          <AddStep
            onFile={async (file) => {
              if (/\.xlsx?$/i.test(file.name)) {
                setNotice("Excel files can't be read here yet. Save the sheet as CSV, or copy the rows and paste them.");
                return;
              }
              const parsed = peopleFromCsv(await file.text());
              addPeople(parsed.people, file.name, parsed.ignored);
            }}
            onPaste={(textBody) => {
              const parsed = peopleFromCsv(textBody);
              addPeople(parsed.people, "your paste", parsed.ignored);
            }}
            onTypeIn={() => {
              setPeople((prev) => (prev.length ? prev : [emptyPerson()]));
              setStep("table");
            }}
            notice={notice}
          />
        ) : null}

        {step === "people" ? (
          <PeopleStep
            people={people}
            toFix={toFix}
            notice={notice}
            onFix={() => setStep(toFix.length > ONE_BY_ONE_LIMIT ? "table" : "fix")}
            onTable={() => setStep("table")}
            onContinue={() => setStep("amount")}
            onAdd={() => setStep("add")}
          />
        ) : null}

        {step === "fix" ? (
          <FixStep
            people={people}
            queue={toFix}
            onUpdate={update}
            onDone={() => setStep(fixQueue(people).length ? "people" : "amount")}
            onTable={() => setStep("table")}
          />
        ) : null}

        {step === "table" ? (
          <TableStep
            people={people}
            currencies={sources.map((s) => s.currency)}
            onUpdate={update}
            onRemove={(id) => setPeople((prev) => prev.filter((p) => p.id !== id))}
            onAdd={() => setPeople((prev) => [...prev, emptyPerson()])}
            onBack={() => leaveTable("people")}
            onContinue={() => leaveTable("amount")}
          />
        ) : null}

        {step === "amount" ? (
          <AmountStep
            sources={sources}
            source={source}
            onSource={(s) => setSource(s)}
            count={ready.length}
            sameAmount={sameAmount}
            onSameAmount={setSameAmount}
            label={label}
            onLabel={setLabel}
            preview={flow.preview.data ?? null}
            pricing={flow.preview.isPending}
            error={flow.preview.error?.message ?? null}
            onRetry={() => runPreview({ label, people: payPeople })}
            onContinue={() => {
              setAck(false);
              setStep("check");
            }}
          />
        ) : null}

        {step === "check" && flow.preview.data && source ? (
          <CheckStep
            preview={flow.preview.data}
            source={source}
            leftOut={toFix.length}
            ack={ack}
            onAck={setAck}
            sending={flow.confirm.isPending}
            error={flow.confirm.error?.message ?? null}
            onSend={send}
          />
        ) : null}

        {step === "sending" && source ? (
          <SendingStep
            run={run.data ?? null}
            label={label}
            onDone={close}
            onFollow={() => run.data && onFollow(run.data, source)}
          />
        ) : null}
      </main>
    </div>
  );
}

const WIDTH: Record<number, string> = { 1: "w-1/5", 2: "w-2/5", 3: "w-3/5", 4: "w-4/5", 5: "w-full" };

function Heading({ title, sub, center }: { title: string; sub?: React.ReactNode; center?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-2", center && "items-center text-center")}>
      <h1 id="stm-title" className="font-display text-page font-bold leading-heading tracking-display desktop:text-hero">
        {title}
      </h1>
      {sub ? <p className="text-lead text-muted-foreground desktop:text-title">{sub}</p> : null}
    </div>
  );
}

function Notice({ tone = "info", children }: { tone?: "info" | "danger" | "warning"; children: React.ReactNode }) {
  return (
    <p
      role="status"
      className={cn(
        "rounded-xl px-4 py-3 text-body-lg",
        tone === "info" && "bg-accent text-foreground",
        tone === "danger" && "bg-destructive-tint text-destructive-text",
        tone === "warning" && "bg-warning-tint text-warning-text",
      )}
    >
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------

function AddStep({
  onFile,
  onPaste,
  onTypeIn,
  notice,
}: {
  onFile: (file: File) => void;
  onPaste: (text: string) => void;
  onTypeIn: () => void;
  notice: string | null;
}) {
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = React.useState(false);
  const [paste, setPaste] = React.useState("");
  return (
    <>
      <Heading title="Who’s getting paid?" sub="Upload your payroll file, or paste rows from a spreadsheet." />
      {notice ? <Notice>{notice}</Notice> : null}
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,.xlsx,.xls"
        className="sr-only"
        aria-label="Upload a payroll file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-input bg-card px-6 py-8 text-center outline-none focus-visible:shadow-focus"
      >
        <span aria-hidden className="flex size-12 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 16V4" />
            <path d="m6 10 6-6 6 6" />
            <path d="M4 20h16" />
          </svg>
        </span>
        <span className="font-display text-headline font-bold">Upload a payroll file</span>
        <span className="text-body-lg text-muted-foreground">CSV from Excel or Google Sheets: names, phone or wallet, amount and currency.</span>
      </button>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" className="rounded-pill" onClick={() => setPasting((v) => !v)}>
          Paste rows
        </Button>
        <Button variant="secondary" className="rounded-pill" onClick={onTypeIn}>
          Type them in
        </Button>
        <Button variant="link" onClick={() => downloadText(sampleCsv(), "mboka-payroll-sample.csv")}>
          Download a sample
        </Button>
      </div>
      {pasting ? (
        <div className="flex flex-col gap-3">
          <Field label="Rows" hint="Copy rows from Excel or Google Sheets, header row included.">
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={8}
              className="w-full rounded-md border border-input bg-input-background p-3 font-mono text-body text-foreground outline-none focus-visible:border-ring focus-visible:shadow-focus"
            />
          </Field>
          <Button className="self-end rounded-pill" disabled={!paste.trim()} onClick={() => onPaste(paste)}>
            Add these people
          </Button>
        </div>
      ) : null}
    </>
  );
}

function PersonRow({ person, issues, onClick }: { person: Person; issues?: number; onClick?: () => void }) {
  const kind = destinationKind(person.destination);
  const meta =
    kind === "phone"
      ? [person.network, person.country].filter(Boolean).join(" · ")
      : kind === "evm" || kind === "stellar"
        ? `Wallet · ${person.network || (kind === "stellar" ? "Stellar" : "chain missing")}`
        : "No destination";
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn(
        "flex min-h-15 w-full items-center gap-3 border-b border-border px-4 py-2.5 text-left last:border-b-0",
        onClick && "cursor-pointer outline-none hover:bg-muted focus-visible:shadow-focus",
      )}
    >
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-accent font-display text-dense font-bold text-accent-foreground">
        {initials(person.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-title font-bold leading-snug">{person.name || "No name"}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-body-lg text-muted-foreground">
          {kind === "phone" ? <OperatorMark network={person.network} className="size-4" /> : null}
          <span className="truncate">
            {meta} · <span className="font-mono">{person.destination || "—"}</span>
          </span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <Amount value={person.amount || null} currency={person.currency || ""} size="sm" />
        {issues ? <Badge tone="danger">Fix</Badge> : null}
      </span>
    </Tag>
  );
}

function PeopleStep({
  people,
  toFix,
  notice,
  onFix,
  onTable,
  onContinue,
  onAdd,
}: {
  people: Person[];
  toFix: Person[];
  notice: string | null;
  onFix: () => void;
  onTable: () => void;
  onContinue: () => void;
  onAdd: () => void;
}) {
  const ready = people.length - toFix.length;
  const byCurrency = people.reduce<Record<string, number>>((acc, p) => {
    const c = (p.currency || "—").toUpperCase();
    acc[c] = (acc[c] ?? 0) + 1;
    return acc;
  }, {});
  const [showAll, setShowAll] = React.useState(false);
  const shown = showAll ? people : [...toFix, ...people.filter((p) => !toFix.includes(p))].slice(0, 5);
  const many = toFix.length > ONE_BY_ONE_LIMIT;
  return (
    <>
      <Heading title={`${people.length} ${people.length === 1 ? "person" : "people"}`} sub="Everyone gets paid in their own currency." />
      {notice ? <Notice>{notice}</Notice> : null}
      <div className="flex flex-wrap gap-2" aria-label="People by currency">
        {Object.entries(byCurrency).map(([c, n]) => (
          <span key={c} className="inline-flex h-9 items-center gap-2 rounded-pill border border-border bg-card px-3 font-mono text-body">
            <b className="font-display">{c}</b> {n}
          </span>
        ))}
      </div>
      {toFix.length ? (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onFix}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-destructive-tint px-4 py-3.5 text-left text-destructive-text outline-none focus-visible:shadow-focus"
          >
            <span className="flex-1 text-body-lg">
              <b>
                {toFix.length} {toFix.length === 1 ? "person needs" : "people need"} a fix
              </b>{" "}
              {many ? "— we’ll open them together in a table." : "before they can be paid."}
            </span>
            <span className="font-display text-body-lg font-bold">{many ? "Fix in table" : "Fix now"} ›</span>
          </button>
          <p className="px-1 text-caption text-muted-foreground">
            {many ? `More than ${ONE_BY_ONE_LIMIT} to fix: the table shows them all.` : `${ONE_BY_ONE_LIMIT} or fewer to fix: we walk you through each person.`}
          </p>
        </div>
      ) : null}
      <section className="flex flex-col gap-2" aria-labelledby="stm-everyone">
        <div className="flex items-center justify-between">
          <h2 id="stm-everyone" className="font-display text-dense font-bold uppercase tracking-overline text-muted-foreground">
            Everyone
          </h2>
          <Button variant="link" onClick={onTable}>
            View as table
          </Button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {shown.map((p) => (
            <PersonRow key={p.id} person={p} issues={checkPerson(p).length} onClick={toFix.includes(p) ? onFix : undefined} />
          ))}
          {people.length > 5 ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="min-h-13 w-full cursor-pointer font-display text-body-lg font-semibold text-link outline-none focus-visible:shadow-focus"
            >
              {showAll ? "Show fewer" : `Show all ${people.length}`}
            </button>
          ) : null}
        </div>
      </section>
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button variant="secondary" className="rounded-pill px-5" onClick={onAdd}>
          Add more people
        </Button>
        <Button className="rounded-pill px-7" disabled={!ready} onClick={onContinue}>
          Continue with {ready} {ready === 1 ? "person" : "people"}
        </Button>
      </div>
      {toFix.length && ready ? (
        <p className="text-center text-body text-muted-foreground">
          The {toFix.length} to fix stay in your draft if you continue without them.
        </p>
      ) : null}
    </>
  );
}

const CHAIN_OPTIONS = WALLET_CHAINS;

/**
 * Fields for what was wrong when this person opened (`initial`), so a field
 * doesn't vanish the moment it becomes valid. Errors show only while the
 * problem is still there.
 */
function IssueFields({
  person,
  initial,
  onUpdate,
}: {
  person: Person;
  initial: Issue[];
  onUpdate: (patch: Partial<Person>) => void;
}) {
  const live = checkPerson(person);
  const issues = initial
    // Amount and currency share one pair of fields.
    .filter((i) => !(i.kind === "currency" && initial.some((j) => j.kind === "amount")))
    .map((i) => ({ ...i, message: live.find((l) => l.kind === i.kind)?.message }));
  return (
    <div className="flex flex-col gap-3">
      {issues.map((issue) => (
        <div key={issue.kind} className="flex flex-col gap-2">
          {issue.kind === "country" ? (
            <>
              {issue.suggestion ? (
                <Button variant="secondary" className="self-start rounded-pill" onClick={() => onUpdate({ country: issue.suggestion! })}>
                  Use {issue.suggestion} ✓
                </Button>
              ) : null}
              <Field label="Country (2 letters)" error={issue.message}>
                <Input value={person.country} maxLength={2} onChange={(e) => onUpdate({ country: e.target.value.toUpperCase() })} />
              </Field>
            </>
          ) : issue.kind === "chain" ? (
            <Field label="Chain" error={issue.message}>
              {(p) => (
                <select
                  {...p}
                  value={person.network}
                  onChange={(e) => onUpdate({ network: e.target.value })}
                  className="h-12 w-full rounded-md border border-input bg-input-background px-3 text-title text-foreground outline-none focus-visible:border-ring focus-visible:shadow-focus"
                >
                  <option value="">Choose chain</option>
                  {CHAIN_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : issue.kind === "network" ? (
            <>
              {mobileNetworksFor(person.country || countryFromPhone(person.destination) || "").length ? (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Common networks">
                  {mobileNetworksFor(person.country || countryFromPhone(person.destination) || "").map((n) => (
                    <Button key={n} variant="secondary" className="rounded-pill" onClick={() => onUpdate({ network: n })}>
                      {n}
                    </Button>
                  ))}
                </div>
              ) : null}
              <Field label="Mobile money network" error={issue.message}>
                <Input value={person.network} maxLength={64} onChange={(e) => onUpdate({ network: e.target.value })} />
              </Field>
            </>
          ) : issue.kind === "amount" || issue.kind === "currency" ? (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Amount" error={live.find((l) => l.kind === "amount")?.message} className="col-span-2">
                <Input inputMode="decimal" value={person.amount} onChange={(e) => onUpdate({ amount: e.target.value.replace(/[^\d.]/g, "") })} />
              </Field>
              <Field label="Currency" error={live.find((l) => l.kind === "currency")?.message}>
                <Input value={person.currency} maxLength={5} onChange={(e) => onUpdate({ currency: e.target.value.toUpperCase() })} />
              </Field>
            </div>
          ) : (
            <Field label={issue.kind === "phone" ? "Phone number" : "Phone or wallet"} error={issue.message}>
              <Input value={person.destination} onChange={(e) => onUpdate({ destination: e.target.value })} />
            </Field>
          )}
        </div>
      ))}
    </div>
  );
}

function FixStep({
  people,
  queue: initialQueue,
  onUpdate,
  onDone,
  onTable,
}: {
  people: Person[];
  queue: Person[];
  onUpdate: (id: string, patch: Partial<Person>) => void;
  onDone: () => void;
  onTable: () => void;
}) {
  // Freeze who's in the queue when the step opens: fixing someone mustn't
  // drop them before they press "Save and next".
  const [ids] = React.useState(() => initialQueue.map((p) => p.id));
  const queue = ids.map((id) => people.find((p) => p.id === id)).filter((p): p is Person => Boolean(p));
  const [initialIssues] = React.useState(() => new Map(initialQueue.map((p) => [p.id, checkPerson(p)])));
  const [skipped, setSkipped] = React.useState<string[]>([]);
  const current = queue.find((p) => !skipped.includes(p.id));
  React.useEffect(() => {
    if (!current) onDone();
  }, [current, onDone]);
  if (!current) return null;
  const first = (initialIssues.get(current.id) ?? checkPerson(current))[0];
  const position = queue.indexOf(current) + 1;
  return (
    <>
      <p className="text-dense font-semibold text-muted-foreground">
        Fix {position} of {queue.length}
      </p>
      <Heading
        title={first?.kind === "country" ? `Which country is ${current.name.split(" ")[0] || "this person"} in?` : first?.kind === "chain" ? "Which chain is this wallet on?" : first?.kind === "network" ? `Which network is ${current.name.split(" ")[0] || "this person"} on?` : `Fix ${current.name || "this person"}`}
        sub={
          <>
            {current.name || "No name"} · <span className="font-mono">{current.destination || "—"}</span>
            {current.amount ? ` · ${current.amount} ${current.currency}` : ""}
          </>
        }
      />
      <IssueFields
        key={current.id}
        person={current}
        initial={initialIssues.get(current.id) ?? checkPerson(current)}
        onUpdate={(patch) => onUpdate(current.id, patch)}
      />
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button variant="secondary" className="rounded-pill px-5" onClick={() => setSkipped((s) => [...s, current.id])}>
          Skip for now
        </Button>
        <Button className="rounded-pill px-7" disabled={checkPerson(current).length > 0} onClick={() => setSkipped((s) => [...s, current.id])}>
          Save and next
        </Button>
      </div>
      <Button variant="link" className="self-center" onClick={onTable}>
        Fix them in a table instead
      </Button>
    </>
  );
}

/** Choices for a picker, keeping a value that came from a file but isn't listed. */
function withCurrent(options: ChoicePickerOption[], value: string): ChoicePickerOption[] {
  return value && !options.some((o) => o.value === value) ? [...options, { value, label: value }] : options;
}

const COUNTRY_OPTIONS: ChoicePickerOption[] = payoutCountries().map((c) => ({ value: c.code, label: c.name, keywords: `${c.code} ${c.currency}` }));

function TableStep({
  people,
  currencies,
  onUpdate,
  onRemove,
  onAdd,
  onBack,
  onContinue,
}: {
  people: Person[];
  /** Funding accounts' currencies, offered after each person's local one. */
  currencies: string[];
  onUpdate: (id: string, patch: Partial<Person>) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  // Rows typed in by hand aren't flagged until someone touches them or tries
  // to continue; rows from a file or draft are checked straight away.
  const [touched, setTouched] = React.useState<ReadonlySet<string>>(() => new Set(people.filter((p) => !isBlankPerson(p)).map((p) => p.id)));
  const [attempted, setAttempted] = React.useState(false);
  const flagged = (p: Person) => attempted || touched.has(p.id);
  const toFix = fixQueue(people).filter(flagged);
  const [filter, setFilter] = React.useState<"fix" | "all">(toFix.length ? "fix" : "all");
  const shown = filter === "fix" ? toFix : people;
  const ready = people.length - fixQueue(people).length;
  const nothingYet = people.every(isBlankPerson);
  const edit = (id: string, patch: Partial<Person>) => {
    setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    onUpdate(id, patch);
  };
  return (
    <>
      {nothingYet ? (
        <Heading title="Who are you paying?" sub="Add each person’s name, phone or wallet, and amount." />
      ) : (
        <Heading
          title={`All ${people.length} ${people.length === 1 ? "person" : "people"}`}
          sub={toFix.length ? "Fix what’s flagged. Everyone else is ready to pay." : "Check each row, then continue."}
        />
      )}
      <div className="flex gap-2" role="group" aria-label="Show">
        {(
          [
            ["fix", `Needs fixing`, toFix.length],
            ["all", "Everyone", people.length],
          ] as const
        ).map(([key, labelText, n]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={cn(
              "inline-flex h-11 cursor-pointer items-center gap-2 rounded-pill border px-4 font-display text-body-lg font-semibold outline-none focus-visible:shadow-focus",
              filter === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground",
            )}
          >
            {labelText} <span className="font-mono">{n}</span>
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {shown.length === 0 ? <p className="px-4 py-8 text-center text-body-lg text-muted-foreground">Nothing to fix. Everyone is ready.</p> : null}
        {shown.map((p) => {
          const issues = flagged(p) ? checkPerson(p) : [];
          return (
            <div key={p.id} className="flex flex-col gap-3 border-b border-border px-4 py-3 last:border-b-0">
              <div className="grid grid-cols-2 gap-2 desktop:grid-cols-[1.4fr_1.6fr_0.6fr_0.9fr_0.8fr_0.6fr_auto] desktop:items-end">
                <Field label="Name" className="col-span-2 desktop:col-span-1">
                  <Input value={p.name} onChange={(e) => edit(p.id, { name: e.target.value })} />
                </Field>
                <Field label="Phone or wallet" className="col-span-2 desktop:col-span-1">
                  <Input className="font-mono" value={p.destination} onChange={(e) => edit(p.id, { destination: e.target.value })} />
                </Field>
                <ChoicePicker
                  id={`stm-${p.id}-country`}
                  label="Country"
                  title="Which country?"
                  placeholder="Choose"
                  searchable
                  value={p.country}
                  options={withCurrent(COUNTRY_OPTIONS, p.country)}
                  onChange={(country) => edit(p.id, { country })}
                />
                <ChoicePicker
                  id={`stm-${p.id}-network`}
                  label="Network or chain"
                  title="Which network or chain?"
                  placeholder="Choose"
                  value={p.network}
                  options={withCurrent(networkOptionsFor(p).map((n) => ({ value: n, label: n })), p.network)}
                  onChange={(network) => edit(p.id, { network })}
                />
                <Field label="Amount">
                  <Input inputMode="decimal" className="font-mono" value={p.amount} onChange={(e) => edit(p.id, { amount: e.target.value.replace(/[^\d.]/g, "") })} />
                </Field>
                <ChoicePicker
                  id={`stm-${p.id}-currency`}
                  label="Currency"
                  title="Which currency do they get?"
                  placeholder="Choose"
                  compactSheet
                  value={p.currency}
                  options={withCurrent(currencyOptionsFor(p, currencies).map((c) => ({ value: c, label: c })), p.currency)}
                  onChange={(currency) => edit(p.id, { currency })}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="col-span-2 justify-self-start desktop:col-span-1 desktop:mb-1.5"
                  aria-label={`Remove ${p.name || "this row"}`}
                  onClick={() => onRemove(p.id)}
                >
                  <span aria-hidden>×</span> <span className="desktop:sr-only">Remove</span>
                </Button>
              </div>
              {issues.length ? (
                <ul className="flex flex-col gap-0.5" aria-label={`${p.name || "Row"} issues`}>
                  {issues.map((i) => (
                    <li key={i.kind} className="text-caption font-semibold text-destructive-text">
                      {i.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button variant="secondary" className="rounded-pill px-5" onClick={onAdd}>
          Add a person
        </Button>
        <Button variant="secondary" className="rounded-pill px-5" onClick={onBack}>
          Back to list
        </Button>
        <Button
          className="rounded-pill px-7"
          onClick={() => {
            if (ready) return onContinue();
            // Nobody ready yet: show what each row is missing.
            setAttempted(true);
            setFilter("fix");
          }}
        >
          {ready ? `Continue with ${ready} ${ready === 1 ? "person" : "people"}` : "Continue"}
        </Button>
      </div>
    </>
  );
}

function SourcePicker({
  sources,
  source,
  onSource,
  available,
}: {
  sources: FundingSource[];
  source: FundingSource | null;
  onSource: (s: FundingSource) => void;
  /** Mboka's balance from the latest preview, fresher than the dashboard's. */
  available?: string | null;
}) {
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState<"stablecoin" | "fiat">(source?.kind ?? "stablecoin");
  const list = sources.filter((s) => s.kind === tab);
  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setTab(source?.kind ?? "stablecoin");
          setOpen((v) => !v);
        }}
        className="flex min-h-17 w-full cursor-pointer items-center gap-3 rounded-t-3xl bg-accent px-5 py-4 text-left outline-none focus-visible:shadow-focus"
      >
        {source ? <SourceMark source={source} /> : null}
        <span className="min-w-0 flex-1">
          <span className="block font-display text-label font-bold uppercase tracking-overline text-accent-foreground">Pay from</span>
          <span className="block truncate text-title font-bold">
            {source ? source.label : "Choose an account"}{" "}
            {source ? <Amount className="text-body font-normal text-muted-foreground" value={available ?? source.available} currency={source.currency} size="sm" /> : null}
          </span>
        </span>
        <span className="inline-flex h-9 items-center gap-1 rounded-pill bg-primary px-3.5 font-display text-body font-semibold text-primary-foreground">
          Change <span aria-hidden>▾</span>
        </span>
      </button>
      {open ? (
        <div role="listbox" aria-label="Accounts" className="absolute inset-x-3 top-18 z-10 rounded-2xl border border-border bg-popover p-2 shadow-float">
          <div className="mb-1.5 flex gap-1 rounded-pill bg-accent p-1" role="tablist">
            {(["stablecoin", "fiat"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cn(
                  "min-h-10 flex-1 cursor-pointer rounded-pill font-display text-body font-semibold outline-none focus-visible:shadow-focus",
                  tab === k ? "bg-primary text-primary-foreground" : "text-accent-foreground",
                )}
              >
                {k === "stablecoin" ? "Stablecoin" : "Fiat"}
              </button>
            ))}
          </div>
          {list.length === 0 ? <p className="px-3 py-4 text-body text-muted-foreground">No {tab} accounts are ready yet.</p> : null}
          {list.map((s) => (
            <button
              key={s.accountId}
              type="button"
              role="option"
              aria-selected={source?.accountId === s.accountId}
              onClick={() => {
                onSource(s);
                setOpen(false);
              }}
              className={cn(
                "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left outline-none hover:bg-muted focus-visible:shadow-focus",
                source?.accountId === s.accountId && "bg-accent",
              )}
            >
              <SourceMark source={s} />
              <span className="min-w-0 flex-1">
                <span className="block text-title font-bold">
                  {s.label} {s.isDefault ? <Badge tone="neutral">Default</Badge> : null}
                </span>
                <Amount value={s.available} currency={s.currency} size="sm" />
              </span>
              {source?.accountId === s.accountId ? <span aria-hidden className="font-bold text-accent-foreground">✓</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AmountStep({
  sources,
  source,
  onSource,
  count,
  sameAmount,
  onSameAmount,
  label,
  onLabel,
  preview,
  pricing,
  error,
  onRetry,
  onContinue,
}: {
  sources: FundingSource[];
  source: FundingSource | null;
  onSource: (s: FundingSource) => void;
  count: number;
  sameAmount: string | null;
  onSameAmount: (v: string | null) => void;
  label: string;
  onLabel: (v: string) => void;
  preview: RunPreview | null;
  pricing: boolean;
  error: string | null;
  onRetry: () => void;
  onContinue: () => void;
}) {
  const [showRates, setShowRates] = React.useState(false);
  const totals = preview?.totals;
  const receive = (preview?.items ?? [])
    .filter((i) => i.status === "ready")
    .reduce<Record<string, number>>((acc, i) => {
      const c = i.receiveCurrency || i.currency;
      acc[c] = (acc[c] ?? 0) + Number(i.receiveAmount || i.amount || 0);
      return acc;
    }, {});
  const rates = Array.from(
    new Map((preview?.items ?? []).filter((i) => i.rate && i.receiveCurrency && i.receiveCurrency !== totals?.currency).map((i) => [i.receiveCurrency!, i.rate!])),
  );
  const rowErrors = (preview?.items ?? []).filter((i) => i.status === "error");
  return (
    <>
      <Heading title="How much?" sub={`To ${count} ${count === 1 ? "person" : "people"}`} center />
      <div className="flex gap-1 self-center rounded-pill bg-muted p-1" role="group" aria-label="Amounts">
        {[
          ["file", "Amounts from your file"],
          ["same", "Same for everyone"],
        ].map(([k, l]) => {
          const on = (k === "same") === (sameAmount !== null);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => onSameAmount(k === "same" ? (sameAmount ?? "") : null)}
              className={cn(
                "min-h-11 cursor-pointer rounded-pill px-4 font-display text-body font-semibold outline-none focus-visible:shadow-focus",
                on ? "bg-card text-foreground shadow-hairline" : "text-muted-foreground",
              )}
            >
              {l}
            </button>
          );
        })}
      </div>
      {sameAmount !== null ? (
        <Field label={`Each person gets (${source?.currency ?? ""} worth)`}>
          <Input inputMode="decimal" className="font-mono" value={sameAmount} onChange={(e) => onSameAmount(e.target.value.replace(/[^\d.]/g, ""))} />
        </Field>
      ) : null}

      <section aria-label="Payment" className="rounded-3xl border border-border bg-card">
        <SourcePicker
          sources={sources}
          source={source}
          onSource={onSource}
          available={preview?.source && preview.source.accountId === source?.accountId ? preview.source.available : null}
        />
        <div className="flex flex-col items-center gap-1.5 border-t border-border px-5 py-5 text-center">
          <span className="rounded-pill bg-accent px-2.5 py-1 font-display text-caption font-bold uppercase tracking-overline text-accent-foreground">
            You send <span aria-hidden>↗</span>
          </span>
          {pricing ? (
            <span className="text-body-lg text-muted-foreground" role="status">
              Working out the total…
            </span>
          ) : totals?.complete ? (
            <Amount value={totals.totalDebit} currency={totals.currency} size="hero" />
          ) : (
            <Amount value={null} currency={source?.currency ?? ""} size="hero" />
          )}
          {totals?.complete ? (
            <span className="text-body text-muted-foreground">
              Fees included: <Amount value={totals.totalFee} currency={totals.currency} size="sm" />
            </span>
          ) : totals && !pricing ? (
            <span className="text-body text-muted-foreground">We can’t estimate the total right now. Each payout is priced when it’s sent.</span>
          ) : null}
        </div>
        <div className="flex flex-col gap-2.5 border-t border-border px-5 py-4">
          <span className="self-center rounded-pill bg-muted px-2.5 py-1 font-display text-caption font-bold uppercase tracking-overline text-muted-foreground">
            They get <span aria-hidden>↘</span>
          </span>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(receive).map(([c, v]) => (
              <div key={c} className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2.5">
                <CurrencyMark currency={c} />
                <Amount value={v} currency={c} size="sm" className="text-link" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {error ? (
        <Notice tone="danger">
          {error}{" "}
          <Button variant="link" onClick={onRetry}>
            Try again
          </Button>
        </Notice>
      ) : null}
      {totals?.covered === false ? (
        <Notice tone="danger">
          Not enough in {source?.label}: you’re <Amount value={totals.shortfall} currency={totals.currency} size="sm" /> short. Pay from another account or add money first.
        </Notice>
      ) : null}
      {rowErrors.length ? (
        <Notice tone="warning">
          {rowErrors.length} {rowErrors.length === 1 ? "person can’t" : "people can’t"} be paid from this account: {rowErrors[0].error}
        </Notice>
      ) : null}

      {rates.length ? (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            aria-expanded={showRates}
            onClick={() => setShowRates((v) => !v)}
            className="flex min-h-13 cursor-pointer items-center justify-between rounded-xl border border-border bg-card px-5 text-body-lg font-semibold outline-none focus-visible:shadow-focus"
          >
            Rates · estimate <span className="font-display text-body text-link">{showRates ? "Hide" : "Show"}</span>
          </button>
          {showRates ? (
            <dl className="px-5">
              {rates.map(([c, r]) => (
                <div key={c} className="flex min-h-9 items-center justify-between text-body-lg">
                  <dt className="text-muted-foreground">{c}</dt>
                  <dd className="font-mono">
                    1 {totals?.currency} = {r} {c}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : null}

      <Field label="Name this payment (optional)">
        <Input value={label} maxLength={120} onChange={(e) => onLabel(e.target.value)} />
      </Field>

      <p className="text-center text-body text-muted-foreground">Nothing is sent yet. You check every total on the next step.</p>
      <div className="flex justify-center">
        <Button className="rounded-pill px-7" disabled={!preview || pricing || !preview.readyCount || totals?.covered === false} onClick={onContinue}>
          Continue
        </Button>
      </div>
    </>
  );
}

function CheckStep({
  preview,
  source,
  leftOut,
  ack,
  onAck,
  sending,
  error,
  onSend,
}: {
  preview: RunPreview;
  source: FundingSource;
  leftOut: number;
  ack: boolean;
  onAck: (v: boolean) => void;
  sending: boolean;
  error: string | null;
  onSend: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const readyItems = preview.items.filter((i) => i.status === "ready");
  const excluded = leftOut + preview.errorCount;
  const currencies = Array.from(new Set(readyItems.map((i) => i.receiveCurrency || i.currency)));
  const needsAck = excluded > 0;
  const complete = preview.totals.complete;
  const sendLabel = complete
    ? `Send ${formatAmount(preview.totals.totalDebit) ?? preview.totals.totalDebit} ${preview.totals.currency}`
    : `Send to ${readyItems.length} ${readyItems.length === 1 ? "person" : "people"}`;
  return (
    <>
      <Heading title="Check and send" center />
      <section aria-label="Payment summary" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex flex-col gap-3 desktop:grid desktop:grid-cols-[1fr_auto_1fr] desktop:items-center desktop:gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <SourceMark source={source} />
            <div className="min-w-0">
              <p className="text-dense text-muted-foreground">You send</p>
              {complete ? (
                <Amount value={preview.totals.totalDebit} currency={preview.totals.currency} size="lg" />
              ) : (
                <Amount value={null} currency={preview.totals.currency} size="lg" />
              )}
              <p className="truncate text-dense text-muted-foreground">from {source.label}</p>
            </div>
          </div>
          <span aria-hidden className="hidden text-muted-foreground desktop:block">
            →
          </span>
          <div className="min-w-0 desktop:text-right">
            <p className="text-dense text-muted-foreground">{readyItems.length} people get</p>
            <p className="font-mono text-title font-medium text-link">{currencies.length} {currencies.length === 1 ? "currency" : "currencies"}</p>
            <p className="truncate text-dense text-muted-foreground">{currencies.join(" · ")}</p>
          </div>
        </div>
        <dl className="divide-y divide-border border-t border-border">
          <Row label="Fees">
            <Amount value={complete ? preview.totals.totalFee : null} currency={preview.totals.currency} size="sm" />
          </Row>
          {preview.label ? <Row label="Name">{preview.label}</Row> : null}
          {excluded ? <Row label="Left out">{excluded} people · kept in your draft</Row> : null}
          <Row label="Total debit" strong>
            <Amount value={complete ? preview.totals.totalDebit : null} currency={preview.totals.currency} size="sm" />
          </Row>
        </dl>
        <Button variant="secondary" className="rounded-xl" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Hide per-person breakdown" : "See per-person breakdown"}
        </Button>
        {open ? (
          <div className="max-h-80 overflow-y-auto" role="table" aria-label="Per person">
            <div role="row" className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-3 pb-1.5 text-caption font-semibold text-muted-foreground">
              <span role="columnheader">Person</span>
              <span role="columnheader" className="text-right">Gets</span>
              <span role="columnheader" className="text-right">Fee</span>
            </div>
            {readyItems.map((i) => (
              <div key={i.rowIndex} role="row" className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-border py-2 text-body">
                <span role="cell" className="flex min-w-0 items-center gap-1.5">
                  <OperatorMark network={i.destinationName} className="size-4" />
                  <span className="truncate">
                    {i.recipientName || i.recipientLabel} {i.destinationName ? <span className="text-muted-foreground">· {i.destinationName}</span> : null}
                  </span>
                </span>
                <span role="cell" className="text-right">
                  <Amount value={i.receiveAmount || i.amount} currency={i.receiveCurrency || i.currency} size="sm" />
                </span>
                <span role="cell" className="text-right text-muted-foreground">
                  <Amount value={i.fee} currency={preview.totals.currency} size="sm" />
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </section>
      <Notice tone="warning">Rates are estimates. Each mobile money rate is fixed when that payout is sent.</Notice>
      {needsAck ? (
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-body-lg">
          <input type="checkbox" className="mt-1 size-4 accent-primary" checked={ack} onChange={(e) => onAck(e.target.checked)} />
          <span>
            Send to {readyItems.length} people now. {excluded} {excluded === 1 ? "person stays" : "people stay"} in your draft to fix and send later.
          </span>
        </label>
      ) : null}
      {error ? <Notice tone="danger">{error} Trying again is safe: this payment won’t be sent twice.</Notice> : null}
      <div className="flex justify-center">
        <Button className="rounded-pill px-7" loading={sending} disabled={sending || (needsAck && !ack)} onClick={onSend}>
          {sendLabel}
        </Button>
      </div>
    </>
  );
}

function Row({ label, strong, children }: { label: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-4 py-1.5 text-body-lg">
      <dt className={cn(strong ? "font-semibold text-foreground" : "text-muted-foreground")}>{label}</dt>
      <dd className={cn("min-w-0 text-right text-foreground", strong && "font-semibold")}>{children}</dd>
    </div>
  );
}

function SendingStep({ run, label, onDone, onFollow }: { run: Run | null; label: string; onDone: () => void; onFollow: () => void }) {
  const progress = run ? runProgress(run) : null;
  const done = progress ? progress.paid + progress.failed >= progress.total && progress.total > 0 : false;
  return (
    <>
      <div className="flex flex-col items-center gap-3 text-center" aria-live="polite">
        <div
          role="progressbar"
          aria-label="People paid"
          aria-valuemin={0}
          aria-valuemax={progress?.total ?? 0}
          aria-valuenow={progress?.paid ?? 0}
          className="flex size-33 flex-col items-center justify-center rounded-pill border-8 border-accent"
        >
          <span className="font-mono text-stat font-medium">{progress?.paid ?? 0}</span>
          <span className="text-caption text-muted-foreground">of {progress?.total ?? "—"} paid</span>
        </div>
        <h1 id="stm-title" className="font-display text-page font-bold tracking-display">
          {!done
            ? `Sending to ${progress?.total ?? "your"} people`
            : progress?.failed
              ? `${progress.paid} of ${progress.total} paid · ${progress.failed} failed`
              : `All ${progress?.paid} people paid`}
        </h1>
        <p className="text-lead text-muted-foreground">{label}</p>
      </div>
      <div className="h-2.5 overflow-hidden rounded-pill bg-muted">
        <div className={cn("h-full rounded-pill bg-primary transition-[width] duration-250 ease-standard", pctClass(progress?.pct ?? 0))} />
      </div>
      {run ? (
        <section aria-label="People" className="overflow-hidden rounded-2xl border border-border bg-card">
          {run.items.slice(0, 5).map((i) => {
            const v = itemStatusView(i.status);
            return (
              <div key={i.rowIndex} className="flex min-h-15 items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0">
                <span aria-hidden className="flex size-9 items-center justify-center rounded-pill bg-accent font-display text-dense font-bold text-accent-foreground">
                  {initials(i.recipientName || "")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-title font-bold">{i.recipientName || i.recipientLabel}</span>
                  <Amount value={i.amount} currency={i.currency} size="sm" className="text-muted-foreground" />
                </span>
                <Badge tone={v.tone}>{v.label}</Badge>
              </div>
            );
          })}
          {run.items.length > 5 ? (
            <button type="button" onClick={onFollow} className="min-h-13 w-full cursor-pointer font-display text-body-lg font-semibold text-link outline-none focus-visible:shadow-focus">
              + {run.items.length - 5} more · see everyone ›
            </button>
          ) : null}
        </section>
      ) : (
        <p role="status" className="text-center text-body-lg text-muted-foreground">
          Starting…
        </p>
      )}
      <div className="flex justify-center gap-2.5">
        <Button variant="secondary" className="rounded-pill px-6" onClick={onDone}>
          Done
        </Button>
        <Button className="rounded-pill px-7" disabled={!run} onClick={onFollow}>
          Follow every payout
        </Button>
      </div>
      <p className="text-center text-body text-muted-foreground">
        {!done
          ? "You can close this. We keep sending and tell you if anyone needs attention."
          : progress?.failed
            ? "Open the payment to see why and send again to the people who failed."
            : "Every payout went through. Receipts are on the payment."}
      </p>
    </>
  );
}

/** Tailwind needs literal class names; progress snaps to 5% steps. */
export function pctClass(pct: number): string {
  const step = Math.max(0, Math.min(100, Math.round(pct / 5) * 5));
  return PCT[step] ?? "w-0";
}
const PCT: Record<number, string> = {
  0: "w-0", 5: "w-[5%]", 10: "w-[10%]", 15: "w-[15%]", 20: "w-1/5", 25: "w-1/4", 30: "w-[30%]", 35: "w-[35%]", 40: "w-2/5", 45: "w-[45%]",
  50: "w-1/2", 55: "w-[55%]", 60: "w-3/5", 65: "w-[65%]", 70: "w-[70%]", 75: "w-3/4", 80: "w-4/5", 85: "w-[85%]", 90: "w-[90%]", 95: "w-[95%]", 100: "w-full",
};
