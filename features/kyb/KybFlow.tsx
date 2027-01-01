"use client";
import * as React from "react";
import MbokaLogo from "@/components/brand/MbokaLogo";
import { DetailRow, Initials, Notice, TickMark } from "@/components/patterns/flow";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { countryName } from "@/lib/data/isoCountries";
import {
  BUSINESS_TYPE_OPTIONS,
  KYB_MAX_UBOS,
  KYB_MIN_UBO_OWNERSHIP,
  REVENUE_RANGE_OPTIONS,
  SOURCE_OF_FUNDS_OPTIONS,
  kybFieldErrors,
  normalizeKybReviewFindings,
  kybOwnershipTotal,
  type KybFieldErrors,
  type KybReviewFindings,
  type KybFormSection,
  type KybWizardAssociateDraft,
} from "@/lib/services/kyb";
import { cn } from "@/lib/utils";
import { CountryField, DateField, FormSection, OptionChips, SelectField } from "./controls";
import { DocumentCard } from "./DocumentCard";
import { NextSteps } from "./NextSteps";
import type { KybFlowProps, KybWizardView } from "./types";

type StepKey = KybFormSection | "documents" | "review";

const STEPS: {
  key: StepKey;
  /** The useKybWizard step this screen belongs to (1 business · 2 address+owners · 3 docs · 4 submit). */
  hook: 1 | 2 | 3 | 4;
  rail: string;
  title: string;
  sub: string;
  why: string;
}[] = [
  {
    key: "business",
    hook: 1,
    rail: "Business details",
    title: "Tell us about your business",
    sub: "Enter the details exactly as they appear on your registration documents.",
    why: "We’re required by law to verify every business before opening accounts. We check these details against official company records.",
  },
  {
    key: "activity",
    hook: 1,
    rail: "Activity",
    title: "What does your business do?",
    sub: "A few quick questions about what you do.",
    why: "Regulators require us to understand how each business will use its account.",
  },
  {
    key: "address",
    hook: 2,
    rail: "Registered address",
    title: "Where is your business registered?",
    sub: "Use the official registered address, not a home address.",
    why: "This must match the address on your registration documents.",
  },
  {
    key: "owners",
    hook: 2,
    rail: "Owners",
    title: "Who owns the business?",
    sub: "We need a few details and an ID for each owner.",
    why: `Anti-money-laundering rules require us to identify everyone who owns ${KYB_MIN_UBO_OWNERSHIP}% or more of a business.`,
  },
  {
    key: "documents",
    hook: 3,
    rail: "Documents",
    title: "Upload your documents",
    sub: "PDF, JPG or PNG, up to 4 MB each.",
    why: "Compliance checks your documents against the details you entered. Clear, complete scans get reviewed faster.",
  },
  {
    key: "review",
    hook: 4,
    rail: "Review",
    title: "Check your details",
    sub: "Make sure everything is right before you submit.",
    why: "Review usually takes 1–2 business days. You can follow progress on the Verification page.",
  },
];

const NEEDED = [
  "Certificate of incorporation",
  "Memorandum and articles of association",
  "Proof of business address from the last 3 months",
  `ID and home address for each owner with ${KYB_MIN_UBO_OWNERSHIP}% or more`,
];

/** Each owner holds at least the threshold, so at most 100 / threshold people can qualify. */
const OWNER_COUNT_OPTIONS = Array.from(
  { length: Math.min(KYB_MAX_UBOS, Math.floor(100 / KYB_MIN_UBO_OWNERSHIP)) },
  (_, i) => ({ value: String(i + 1), label: String(i + 1) }),
);

const ID_TYPES = [
  { value: "Passport", label: "Passport" },
  { value: "NationalIDCard", label: "National ID" },
  { value: "DrivingLicense", label: "Driver’s licence" },
  { value: "ResidencePermit", label: "Residence permit" },
] as const;

function labelOf(options: readonly { value: string; label: string }[], value: string): string {
  return options.find((o) => o.value === value)?.label ?? "—";
}

const SECTION_KEYS: Record<KybFormSection, string[]> = {
  business: ["legalName", "registrationNumber", "country", "taxId", "incorporationDate", "businessType"],
  activity: ["industry", "website", "estimatedEmployees", "annualRevenueRange", "sourceOfFunds"],
  address: ["street", "street2", "city", "postCode", "state", "addressCountry"],
  owners: ["ownershipRemainderNote", "ownershipTotal"],
};

/** Which screen a field error belongs to. */
function sectionOfKey(key: string): KybFormSection | null {
  if (key.startsWith("owners.")) return "owners";
  for (const [section, keys] of Object.entries(SECTION_KEYS)) {
    if (keys.includes(key)) return section as KybFormSection;
  }
  return null;
}

function firstIndexOfHook(hook: number): number {
  return STEPS.findIndex((s) => s.hook === hook);
}
function lastIndexOfHook(hook: number): number {
  let last = 0;
  STEPS.forEach((s, i) => {
    if (s.hook === hook) last = i;
  });
  return last;
}

function taxIdHint(country: string): string {
  switch (country.trim().toUpperCase()) {
    case "KE":
      return "Your KRA PIN.";
    case "NG":
      return "Your Tax Identification Number (TIN).";
    case "GH":
      return "Your TIN or Ghana Card number used for tax.";
    default:
      return "Your business tax identification number, if you have one.";
  }
}

function displayDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso || "—";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function ownerName(a: KybWizardAssociateDraft, i: number): string {
  return [a.firstName, a.lastName].map((s) => s.trim()).filter(Boolean).join(" ") || `Owner ${i + 1}`;
}

function cleanPhone(v: string): string {
  const kept = v.replace(/[^\d+]/g, "");
  return kept.startsWith("+") ? `+${kept.slice(1).replace(/\+/g, "")}` : kept.replace(/\+/g, "");
}

function withHttps(v: string): string {
  const t = v.trim();
  if (!t || /^https?:\/\//i.test(t)) return t;
  return `https://${t}`;
}

/** Percent input with a fixed % suffix. */
function PercentInput(props: React.ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <Input {...props} inputMode="decimal" className="pr-10" />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-lead text-muted-foreground">
        %
      </span>
    </div>
  );
}

export default function KybFlow({ wizard: w, onClose, initialScreen, changesRequested }: KybFlowProps) {
  const [ui, setUi] = React.useState(() => {
    const wanted = initialScreen ? STEPS.findIndex((s) => s.key === initialScreen) : -1;
    return wanted >= 0 && STEPS[wanted].hook === w.step ? wanted : firstIndexOfHook(w.step);
  });
  const [attempted, setAttempted] = React.useState<Partial<Record<StepKey, boolean>>>({});
  const [openOwner, setOpenOwner] = React.useState(0);
  const [confirmRemove, setConfirmRemove] = React.useState<number | null>(null);
  const [pendingCount, setPendingCount] = React.useState<number | null>(null);
  const [ownerSameAddress, setOwnerSameAddress] = React.useState<Record<string, boolean>>({});
  const pendingTarget = React.useRef<number | null>(null);
  const prevHook = React.useRef(w.step);
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const firstRender = React.useRef(true);

  const step = STEPS[ui];
  const draft = w.draft;

  // After a reload: business details already saved but activity not yet → open on activity.
  const [handledResume, setHandledResume] = React.useState(w.resumeVersion);
  if (w.resumeVersion !== handledResume) {
    setHandledResume(w.resumeVersion);
    if (w.resumeVersion && w.step === 1 && ui === 0 && !Object.keys(kybFieldErrors(draft, "business")).length) setUi(1);
  }

  // Keep the screen in step with the wizard hook (it moves on save, resume and Back).
  React.useEffect(() => {
    const hook = w.step;
    if (STEPS[ui]?.hook !== hook) {
      const target = pendingTarget.current;
      if (target != null && STEPS[target]?.hook === hook) setUi(target);
      else setUi(hook > prevHook.current ? firstIndexOfHook(hook) : lastIndexOfHook(hook));
    }
    pendingTarget.current = null;
    prevHook.current = hook;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to hook moves
  }, [w.step]);

  // New screen: back to the top, focus the heading for screen readers.
  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    scrollerRef.current?.scrollTo?.({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [ui]);

  // A sole trader owns the whole business: prefill 100% for the only owner.
  React.useEffect(() => {
    const only = draft.associates.length === 1 ? draft.associates[0] : null;
    if (step.key === "owners" && draft.businessType === "SoleTrader" && only && !only.ownershipPercentage.trim()) {
      w.patchAssociate(0, { ownershipPercentage: "100" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when arriving at owners
  }, [step.key]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // Let an open picker sheet or confirm dialog take Esc first.
      if (document.querySelector('.ep-choice-overlay, [data-slot="dialog"]')) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const section: KybFormSection | null =
    step.key === "documents" || step.key === "review" ? null : step.key;

  const errorsFor = (key: KybFormSection): KybFieldErrors => {
    const e = kybFieldErrors(draft, key);
    if (!w.registeredPostalRequired) delete e.postCode;
    return e;
  };
  // The backend's reasons for this screen's fields win over the browser's own checks.
  const serverErrors = Object.fromEntries(
    Object.entries(w.serverFieldErrors).filter(([k]) => section && sectionOfKey(k) === section),
  );
  const errors: KybFieldErrors = {
    ...(section && attempted[section] ? errorsFor(section) : {}),
    ...serverErrors,
  };

  const focusFirstError = () => {
    requestAnimationFrame(() => {
      const el = scrollerRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
      el?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      if (el && "focus" in el && el.matches("input, select, textarea, button")) el.focus({ preventScroll: true });
    });
  };

  const goNext = async () => {
    if (section) {
      const e = errorsFor(section);
      if (Object.keys(e).length) {
        setAttempted((a) => ({ ...a, [section]: true }));
        if (section === "owners") {
          const bad = draft.associates.findIndex((_, i) => Object.keys(e).some((k) => k.startsWith(`owners.${i}.`)));
          if (bad >= 0) setOpenOwner(bad);
        }
        focusFirstError();
        return;
      }
    }
    const next = STEPS[ui + 1];
    if (next && next.hook === step.hook) {
      // Save this screen now, so a reload (or another device) resumes from here.
      if ((step.key === "business" || step.key === "address") && !(await w.saveProgress(step.key))) return;
      setUi(ui + 1);
      return;
    }
    await w.nextStep();
  };

  const goBack = () => {
    const prev = STEPS[ui - 1];
    if (!prev) return;
    if (prev.hook === step.hook) setUi(ui - 1);
    else w.backStep();
  };

  const editStep = (target: number) => {
    const hops = w.step - STEPS[target].hook;
    if (hops <= 0) {
      setUi(target);
      return;
    }
    pendingTarget.current = target;
    for (let i = 0; i < hops; i += 1) w.backStep();
  };

  const patchOwner = (i: number, patch: Partial<KybWizardAssociateDraft>) => {
    w.patchAssociate(i, patch);
    const a = draft.associates[i];
    if (a && ownerSameAddress[a.id] && ("street" in patch || "city" in patch)) {
      setOwnerSameAddress((s) => ({ ...s, [a.id]: false }));
    }
  };

  const setSameAddress = (i: number, on: boolean) => {
    const a = draft.associates[i];
    if (!a) return;
    setOwnerSameAddress((s) => ({ ...s, [a.id]: on }));
    if (on) {
      w.patchAssociate(i, {
        street: draft.street,
        street2: draft.street2,
        city: draft.city,
        postCode: draft.postCode,
        state: draft.state,
      });
    }
  };

  const hasDetails = (a: KybWizardAssociateDraft) =>
    [a.firstName, a.lastName, a.email, a.idNumber, a.street].some((v) => v.trim());

  /** Grow or shrink the owner list to the count picked; confirm before dropping filled-in owners. */
  const setOwnerCount = (n: number) => {
    const current = draft.associates.length;
    if (n === current) return;
    if (n < current && draft.associates.slice(n).some(hasDetails)) {
      setPendingCount(n);
      return;
    }
    w.setUboCount(n);
    setOpenOwner(n > current ? current : 0);
  };

  const confirmOwnerCount = () => {
    if (pendingCount == null) return;
    w.setUboCount(pendingCount);
    setOpenOwner(0);
    setPendingCount(null);
  };

  const removeOwner = (i: number) => {
    w.patchDraft({ associates: draft.associates.filter((_, j) => j !== i) });
    setOpenOwner(0);
    setConfirmRemove(null);
  };

  // When the backend rejects a field on another screen, take the user there.
  React.useEffect(() => {
    const first = Object.keys(w.serverFieldErrors)[0];
    if (!first) return;
    const target = STEPS.findIndex((s) => s.key === sectionOfKey(first));
    const owner = first.match(/^owners\.(\d+)\./);
    const t = window.setTimeout(() => {
      if (owner) setOpenOwner(Number(owner[1]));
      if (target >= 0 && target !== ui) editStep(target);
      focusFirstError();
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when new backend errors arrive
  }, [w.serverFieldErrors]);

  /* ───────────────────────── Submitted ───────────────────────── */
  if (w.submitted) {
    const outcome = w.submitOutcome;
    const title = outcome === "approved" ? "Your business is verified" : outcome === "rejected" ? "We need a few changes" : "Submitted for review";
    const body =
      outcome === "approved"
        ? "Accounts and payouts are now unlocked."
        : outcome === "rejected"
          ? "Compliance needs changes before you can continue. Open Verification to see what to fix and resubmit."
          : "Review usually takes 1–2 business days. Accounts unlock as soon as you’re approved.";
    return (
      <Shell scrollerRef={scrollerRef} onClose={onClose} hideChrome>
        <main className="mx-auto my-auto flex w-full max-w-130 flex-col items-center gap-5 px-4 py-8 text-center">
          <span
            aria-hidden
            className={cn(
              "flex size-16 items-center justify-center rounded-pill",
              outcome === "rejected" ? "bg-destructive-tint text-destructive-text" : "bg-accent text-accent-foreground",
            )}
          >
            {outcome === "rejected" ? <span className="font-display text-page font-bold">!</span> : <TickMark className="size-8" />}
          </span>
          <div className="flex flex-col gap-2">
            <h1 id="kyb-flow-title" className="font-display text-page-sm font-bold leading-heading tracking-heading text-foreground desktop:text-page">
              {title}
            </h1>
            <p className="text-lead leading-body text-muted-foreground">{body}</p>
          </div>
          {outcome === "submitted" ? <NextSteps className="w-full" /> : null}
          <Button block onClick={onClose} className="desktop:w-auto desktop:px-10">
            Done
          </Button>
        </main>
      </Shell>
    );
  }

  /* ───────────────────────── Screens ───────────────────────── */
  let body: React.ReactNode = null;

  if (step.key === "business") {
    const us = draft.country.trim().toUpperCase() === "US";
    body = (
      <>
        <details className="group rounded-xl border border-border bg-card desktop:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-body-lg font-semibold text-foreground">
            What you’ll need · about 10 minutes
            <span aria-hidden className="text-muted-foreground transition-transform duration-150 group-open:rotate-180">
              ▾
            </span>
          </summary>
          <NeededList className="px-4 pb-4" />
        </details>
        <FormSection>
          <Field label="Legal business name" hint="As shown on your certificate of incorporation." error={errors.legalName} labelStyle="form">
            <Input value={draft.legalName} autoComplete="organization" onChange={(e) => w.patchDraft({ legalName: e.target.value })} />
          </Field>
          <div className="grid gap-5 desktop:grid-cols-2">
            <SelectField
              label="Business type"
              value={draft.businessType}
              options={BUSINESS_TYPE_OPTIONS}
              error={errors.businessType}
              onChange={(v) => w.patchDraft({ businessType: v })}
            />
            <CountryField
              label="Country of registration"
              value={draft.country}
              error={errors.country}
              onChange={(code) => w.patchDraft({ country: code })}
            />
          </div>
          <div className="grid gap-5 desktop:grid-cols-2">
            <Field label="Registration number" hint="On your certificate of incorporation." error={errors.registrationNumber} labelStyle="form">
              <Input value={draft.registrationNumber} onChange={(e) => w.patchDraft({ registrationNumber: e.target.value })} />
            </Field>
            <Field
              label={us ? "EIN" : "Tax ID"}
              optional={!us}
              hint={us ? "Your 9-digit Employer Identification Number." : taxIdHint(draft.country)}
              error={errors.taxId}
              labelStyle="form"
            >
              <Input value={draft.taxId} onChange={(e) => w.patchDraft({ taxId: e.target.value })} />
            </Field>
          </div>
          <DateField
            legend="Date of incorporation"
            hint="For example, 14 March 2019"
            value={draft.incorporationDate}
            error={errors.incorporationDate}
            onChange={(v) => w.patchDraft({ incorporationDate: v })}
          />
        </FormSection>
      </>
    );
  }

  if (step.key === "activity") {
    body = (
      <FormSection>
        <Field label="Industry" hint="In a few words, for example “Logistics” or “Software”." error={errors.industry} labelStyle="form">
          <Input value={draft.industry} onChange={(e) => w.patchDraft({ industry: e.target.value })} />
        </Field>
        <Field label="Website" hint="Must start with https://" error={errors.website} labelStyle="form">
          <Input
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://"
            value={draft.website}
            onChange={(e) => w.patchDraft({ website: e.target.value })}
            onBlur={(e) => {
              const fixed = withHttps(e.target.value);
              if (fixed !== e.target.value) w.patchDraft({ website: fixed });
            }}
          />
        </Field>
        <OptionChips
          name="kyb-revenue"
          legend="Annual revenue"
          optional
          hint="Roughly, in US dollars. Helps us estimate how much you’ll move through Mboka."
          value={draft.annualRevenueRange}
          options={REVENUE_RANGE_OPTIONS}
          error={errors.annualRevenueRange}
          onChange={(v) => w.patchDraft({ annualRevenueRange: v })}
        />
        <OptionChips
          name="kyb-funds"
          legend="Main source of funds"
          hint="Where the money in your account will mostly come from."
          value={draft.sourceOfFunds}
          options={SOURCE_OF_FUNDS_OPTIONS}
          error={errors.sourceOfFunds}
          onChange={(v) => w.patchDraft({ sourceOfFunds: v })}
        />
      </FormSection>
    );
  }

  if (step.key === "address") {
    body = (
      <FormSection>
        <Field label="Street address" error={errors.street} labelStyle="form">
          <Input value={draft.street} autoComplete="address-line1" onChange={(e) => w.patchDraft({ street: e.target.value })} />
        </Field>
        <Field label="Building, floor or suite" optional labelStyle="form">
          <Input value={draft.street2} autoComplete="address-line2" onChange={(e) => w.patchDraft({ street2: e.target.value })} />
        </Field>
        <div className="grid gap-5 desktop:grid-cols-2">
          <Field label="City" error={errors.city} labelStyle="form">
            <Input value={draft.city} autoComplete="address-level2" onChange={(e) => w.patchDraft({ city: e.target.value })} />
          </Field>
          <Field label="Postal code" optional={!w.registeredPostalRequired} error={errors.postCode} labelStyle="form">
            <Input value={draft.postCode} autoComplete="postal-code" onChange={(e) => w.patchDraft({ postCode: e.target.value })} />
          </Field>
        </div>
        <Field label="State or county" optional labelStyle="form">
          <Input value={draft.state} autoComplete="address-level1" onChange={(e) => w.patchDraft({ state: e.target.value })} />
        </Field>
        <CountryField
          label="Country"
          value={draft.addressCountry}
          error={errors.addressCountry}
          onChange={(code) => w.patchDraft({ addressCountry: code })}
        />
      </FormSection>
    );
  }

  if (step.key === "owners") {
    const total = kybOwnershipTotal(draft);
    const rest = Math.round((100 - total) * 100) / 100;
    const dropped = pendingCount != null ? draft.associates.slice(pendingCount).filter(hasDetails) : [];
    body = (
      <>
        {draft.businessType === "SoleTrader" ? null : (
          <OptionChips
            name="kyb-owner-count"
            legend={`How many people own ${KYB_MIN_UBO_OWNERSHIP}% or more of ${draft.legalName.trim() || "the business"}?`}
            hint="Count anyone who holds shares directly or through another company."
            columns={OWNER_COUNT_OPTIONS.length === 4 ? 4 : undefined}
            value={OWNER_COUNT_OPTIONS.some((o) => o.value === String(draft.associates.length)) ? String(draft.associates.length) : ""}
            options={OWNER_COUNT_OPTIONS}
            onChange={(v) => setOwnerCount(Number(v))}
          />
        )}

        <Dialog open={pendingCount != null} onOpenChange={(o) => !o && setPendingCount(null)}>
          {pendingCount != null ? (
            <DialogContent
              layer="flow"
              size="sm"
              title={dropped.length === 1 ? `Remove ${ownerName(dropped[0], pendingCount)}?` : `Remove ${dropped.length} owners?`}
              description={`Going down to ${pendingCount} ${pendingCount === 1 ? "owner" : "owners"} deletes the details you entered for ${dropped
                .map((a) => ownerName(a, draft.associates.indexOf(a)))
                .join(" and ")}.`}
              footer={
                <>
                  <Button variant="secondary" onClick={() => setPendingCount(null)}>
                    Keep them
                  </Button>
                  <Button variant="destructive" onClick={confirmOwnerCount}>
                    Remove
                  </Button>
                </>
              }
            >
              {null}
            </DialogContent>
          ) : null}
        </Dialog>

        <ul className="flex flex-col gap-3" aria-label="Owners">
          {draft.associates.map((a, i) => {
            const open = openOwner === i;
            const prefix = `owners.${i}.`;
            const ownerErrors = Object.keys(errors).filter((k) => k.startsWith(prefix)).length;
            const err = (f: string) => errors[prefix + f];
            const tax = (a.country || draft.addressCountry).trim().toUpperCase();
            const panelId = `kyb-owner-${a.id}`;
            const same = !!ownerSameAddress[a.id];
            return (
              <li key={a.id} className={cn("rounded-2xl border bg-card", ownerErrors ? "border-destructive" : "border-border")}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => setOpenOwner(open ? -1 : i)}
                  className="flex min-h-18 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none focus-visible:shadow-focus"
                >
                  <Initials name={a.firstName.trim() || a.lastName.trim() ? ownerName(a, i) : String(i + 1)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lead font-semibold text-foreground">{ownerName(a, i)}</span>
                    <span className="block truncate text-body text-muted-foreground">
                      {[a.ownershipPercentage.trim() ? `${a.ownershipPercentage}% owner` : null, i === 0 ? "Main contact" : null]
                        .filter(Boolean)
                        .join(" · ") || "Add their details"}
                    </span>
                  </span>
                  {ownerErrors ? <Badge tone="danger">{ownerErrors === 1 ? "1 to fix" : `${ownerErrors} to fix`}</Badge> : null}
                  <span aria-hidden className={cn("text-muted-foreground transition-transform duration-150", open && "rotate-180")}>
                    ▾
                  </span>
                </button>
                {open ? (
                  <div id={panelId} className="flex flex-col gap-8 border-t border-border px-4 pb-5 pt-5">
                    <FormSection title="Personal details">
                      <div className="grid gap-5 desktop:grid-cols-2">
                        <Field label="First name" error={err("firstName")} labelStyle="form">
                          <Input value={a.firstName} autoComplete="given-name" onChange={(e) => patchOwner(i, { firstName: e.target.value })} />
                        </Field>
                        <Field label="Last name" error={err("lastName")} labelStyle="form">
                          <Input value={a.lastName} autoComplete="family-name" onChange={(e) => patchOwner(i, { lastName: e.target.value })} />
                        </Field>
                      </div>
                      <DateField
                        legend="Date of birth"
                        hint="For example, 27 March 1985"
                        autoCompletePrefix="bday"
                        value={a.dateOfBirth}
                        error={err("dateOfBirth")}
                        onChange={(v) => patchOwner(i, { dateOfBirth: v })}
                      />
                      <Field label="Ownership" hint={`Between ${KYB_MIN_UBO_OWNERSHIP}% and 100%.`} error={err("ownershipPercentage")} labelStyle="form">
                        {(p) => (
                          <PercentInput
                            {...p}
                            value={a.ownershipPercentage}
                            onChange={(e) => patchOwner(i, { ownershipPercentage: e.target.value.replace(/[^\d.]/g, "") })}
                          />
                        )}
                      </Field>
                    </FormSection>

                    <FormSection title="Contact">
                      <Field label="Email" error={err("email")} labelStyle="form">
                        <Input type="email" autoComplete="email" value={a.email} onChange={(e) => patchOwner(i, { email: e.target.value.trim() })} />
                      </Field>
                      <Field label="Phone number" hint="With country code, for example +254 712 345 678." error={err("phoneNumber")} labelStyle="form">
                        <Input
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder="+"
                          value={a.phoneNumber}
                          onChange={(e) => patchOwner(i, { phoneNumber: cleanPhone(e.target.value) })}
                        />
                      </Field>
                    </FormSection>

                    <FormSection title="Identity">
                      <OptionChips
                        name={`kyb-id-${a.id}`}
                        legend="ID type"
                        columns={2}
                        value={a.idType}
                        options={[...ID_TYPES]}
                        error={err("idType")}
                        onChange={(v) => patchOwner(i, { idType: v })}
                      />
                      <Field label="ID number" error={err("idNumber")} labelStyle="form">
                        <Input value={a.idNumber} onChange={(e) => patchOwner(i, { idNumber: e.target.value })} />
                      </Field>
                      <CountryField
                        label="Country of tax residence"
                        value={a.country}
                        error={err("country")}
                        onChange={(code) => patchOwner(i, { country: code })}
                      />
                      {tax === "NG" ? (
                        <div className="grid gap-5 desktop:grid-cols-2">
                          <Field label="BVN" hint="11 digits." error={err("bvn")} labelStyle="form">
                            <Input mono inputMode="numeric" value={a.bvn} onChange={(e) => patchOwner(i, { bvn: e.target.value.replace(/\D/g, "").slice(0, 11) })} />
                          </Field>
                          <Field label="NIN" hint="11 digits." error={err("nin")} labelStyle="form">
                            <Input mono inputMode="numeric" value={a.nin} onChange={(e) => patchOwner(i, { nin: e.target.value.replace(/\D/g, "").slice(0, 11) })} />
                          </Field>
                        </div>
                      ) : null}
                    </FormSection>

                    <FormSection title="Home address">
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body-lg text-foreground">
                        <input
                          type="checkbox"
                          checked={same}
                          onChange={(e) => setSameAddress(i, e.target.checked)}
                          className="size-5 shrink-0 cursor-pointer accent-primary"
                        />
                        Same as the business address
                      </label>
                      {same ? null : (
                        <>
                          <Field label="Street address" error={err("street")} labelStyle="form">
                            <Input value={a.street} onChange={(e) => patchOwner(i, { street: e.target.value })} />
                          </Field>
                          <Field label="Apartment or building" optional labelStyle="form">
                            <Input value={a.street2} onChange={(e) => patchOwner(i, { street2: e.target.value })} />
                          </Field>
                          <div className="grid gap-5 desktop:grid-cols-2">
                            <Field label="City" error={err("city")} labelStyle="form">
                              <Input value={a.city} onChange={(e) => patchOwner(i, { city: e.target.value })} />
                            </Field>
                            <Field label="Postal code" optional labelStyle="form">
                              <Input value={a.postCode} onChange={(e) => patchOwner(i, { postCode: e.target.value })} />
                            </Field>
                          </div>
                          <Field label="State or county" optional labelStyle="form">
                            <Input value={a.state} onChange={(e) => patchOwner(i, { state: e.target.value })} />
                          </Field>
                        </>
                      )}
                    </FormSection>

                    {i > 0 ? (
                      <Button variant="ghost" size="sm" className="h-11 self-start text-destructive-text" onClick={() => setConfirmRemove(i)}>
                        Remove {ownerName(a, i)}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        <Dialog open={confirmRemove != null} onOpenChange={(o) => !o && setConfirmRemove(null)}>
          {confirmRemove != null && draft.associates[confirmRemove] ? (
            <DialogContent
              layer="flow"
              size="sm"
              title={`Remove ${ownerName(draft.associates[confirmRemove], confirmRemove)}?`}
              description="The details you entered for this owner will be deleted."
              footer={
                <>
                  <Button variant="secondary" onClick={() => setConfirmRemove(null)}>
                    Keep owner
                  </Button>
                  <Button variant="destructive" onClick={() => removeOwner(confirmRemove)}>
                    Remove owner
                  </Button>
                </>
              }
            >
              {null}
            </DialogContent>
          ) : null}
        </Dialog>

        <div className="flex flex-col gap-3 rounded-xl bg-muted p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body-lg font-semibold text-foreground">Ownership listed</span>
            <span className="font-mono text-lead font-medium tabular-nums text-foreground">{total}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Ownership listed"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, total)}
            className="h-1.5 overflow-hidden rounded-pill bg-surface-3"
          >
            <div
              className={cn("h-full rounded-pill", total > 100 ? "bg-destructive" : "bg-primary")}
              style={{ width: `${Math.min(100, total)}%` }}
            />
          </div>
          {errors.ownershipTotal ? (
            <p role="alert" className="text-body font-semibold text-destructive-text">
              {errors.ownershipTotal}
            </p>
          ) : null}
          {total > 0 && total < 100 ? (
            <Field
              label={`Who owns the other ${rest}%?`}
              hint={`For example, people with less than ${KYB_MIN_UBO_OWNERSHIP}% each, a trust or a parent company.`}
              error={errors.ownershipRemainderNote}
              labelStyle="form"
            >
              <Input value={draft.ownershipRemainderNote} onChange={(e) => w.patchDraft({ ownershipRemainderNote: e.target.value })} />
            </Field>
          ) : null}
        </div>
      </>
    );
  }

  if (step.key === "documents") {
    const done = w.docRows.filter((r) => r.submitted).length;
    const groups = [
      { title: "Business documents", rows: w.docRows.map((row, index) => ({ row, index })).filter((x) => x.row.category === "business") },
      {
        title: draft.associates.length > 1 ? "Owner documents" : `Documents for ${ownerName(draft.associates[0] ?? ({} as KybWizardAssociateDraft), 0)}`,
        rows: w.docRows.map((row, index) => ({ row, index })).filter((x) => x.row.category === "shareholder"),
      },
    ];
    body = !w.docRows.length && w.error && !w.busy ? (
      <EmptyState
        tone="error"
        title="We couldn’t load your document checklist"
        description="Go back and continue again to retry."
        action={
          <Button variant="secondary" onClick={goBack}>
            Back to owners
          </Button>
        }
      />
    ) : !w.docRows.length ? (
      <div className="flex flex-col gap-3" aria-busy="true">
        <p className="sr-only" role="status">
          Loading your document checklist
        </p>
        {[0, 1, 2].map((k) => (
          <Skeleton key={k} className="h-28 rounded-xl motion-reduce:animate-none" />
        ))}
      </div>
    ) : (
      <>
        {groups
          .filter((g) => g.rows.length)
          .map((g, gi) => (
            <section key={g.title} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 className="font-display text-title font-bold tracking-title text-foreground">{g.title}</h2>
                {gi === 0 ? (
                  <span className="flex items-center gap-2 text-body-lg text-muted-foreground" role="status">
                    <span>
                      <span className="font-semibold text-foreground">{done}</span> of {w.docRows.length} uploaded
                    </span>
                    {w.docsComplete ? <Badge tone="success">All done</Badge> : null}
                  </span>
                ) : null}
              </div>
              <ul className="flex flex-col gap-3">
                {g.rows.map(({ row, index }) => (
                  <DocumentCard
                    key={`${row.requirementType}-${row.associateRefId ?? ""}`}
                    row={row}
                    index={index}
                    disabled={w.busy}
                    onPick={w.setDocumentFile}
                    onRetry={(i) => void w.uploadDocumentRow(i, w.docRows[i]?.file)}
                    onView={(i) => void w.openDocument(i, "view")}
                    onReplace={w.replaceDocumentRow}
                  />
                ))}
              </ul>
            </section>
          ))}
      </>
    );
  }

  if (step.key === "review") {
    body = (
      <>
        <ReviewSection title="Business details" onEdit={() => editStep(0)}>
          <DetailRow label="Legal name">{draft.legalName || "—"}</DetailRow>
          <DetailRow label="Registration number">{draft.registrationNumber || "—"}</DetailRow>
          <DetailRow label="Country">{countryName(draft.country) || draft.country}</DetailRow>
          <DetailRow label="Business type">{labelOf(BUSINESS_TYPE_OPTIONS, draft.businessType)}</DetailRow>
          <DetailRow label="Incorporated">{displayDate(draft.incorporationDate)}</DetailRow>
          {draft.taxId.trim() ? <DetailRow label="Tax ID">{draft.taxId}</DetailRow> : null}
        </ReviewSection>
        <ReviewSection title="Activity" onEdit={() => editStep(1)}>
          <DetailRow label="Industry">{draft.industry || "—"}</DetailRow>
          <DetailRow label="Website">
            <span className="break-all">{draft.website || "—"}</span>
          </DetailRow>
          {draft.annualRevenueRange ? (
            <DetailRow label="Annual revenue">{labelOf(REVENUE_RANGE_OPTIONS, draft.annualRevenueRange)}</DetailRow>
          ) : null}
          <DetailRow label="Source of funds">{labelOf(SOURCE_OF_FUNDS_OPTIONS, draft.sourceOfFunds)}</DetailRow>
        </ReviewSection>
        <ReviewSection title="Registered address" onEdit={() => editStep(2)}>
          <DetailRow label="Address">
            {[draft.street, draft.street2, draft.city, draft.state, draft.postCode, countryName(draft.addressCountry)]
              .map((s) => (s || "").trim())
              .filter(Boolean)
              .join(", ")}
          </DetailRow>
        </ReviewSection>
        <ReviewSection title="Owners" onEdit={() => editStep(3)}>
          {draft.associates.map((a, i) => (
            <DetailRow key={a.id} label={ownerName(a, i)}>
              <span className="font-mono tabular-nums">{a.ownershipPercentage}%</span>
            </DetailRow>
          ))}
        </ReviewSection>
        <ReviewSection title="Documents" onEdit={() => editStep(4)}>
          {w.docRows.map((r, i) => (
            <DetailRow key={`${r.requirementType}-${r.associateRefId ?? ""}`} label={r.label}>
              {r.submitted ? (
                r.uploadedDocId && r.downloadable ? (
                  <Button variant="link" onClick={() => void w.openDocument(i, "view")}>
                    View
                  </Button>
                ) : (
                  <Badge tone="success">Uploaded</Badge>
                )
              ) : (
                <Badge tone="warning">Missing</Badge>
              )}
            </DetailRow>
          ))}
        </ReviewSection>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-4 text-body-lg leading-body text-foreground has-focus-visible:shadow-focus">
          <input
            type="checkbox"
            checked={draft.attestedAccurate}
            onChange={(e) => w.patchDraft({ attestedAccurate: e.target.checked })}
            className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
          />
          <span>I confirm that the information and documents I’ve provided are accurate and complete.</span>
        </label>
      </>
    );
  }

  const isReview = step.key === "review";
  const primaryLabel = w.docsUploading
    ? "Uploading…"
    : w.busy
      ? isReview
        ? "Submitting…"
        : "Saving…"
      : isReview
        ? "Submit for review"
        : `Continue to ${STEPS[ui + 1]?.rail.toLowerCase() ?? "next step"}`;
  const primaryDisabled = w.docsUploading || (isReview && (!w.docsComplete || !draft.attestedAccurate));

  return (
    <Shell scrollerRef={scrollerRef} onClose={onClose} position={ui + 1} total={STEPS.length}>
      <div className="mx-auto flex w-full max-w-content flex-1 gap-8 px-4 pt-6 desktop:px-8 desktop:pt-8">
        <aside className="sticky top-24 hidden w-64 shrink-0 flex-col gap-6 self-start desktop:flex" aria-label="Verification steps">
          <ol className="flex flex-col gap-1">
            {STEPS.map((s, i) => {
              const state = i < ui ? "done" : i === ui ? "current" : "todo";
              return (
                <li key={s.key} aria-current={state === "current" ? "step" : undefined} className="flex items-center gap-3 py-1.5">
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-pill font-display text-dense font-bold",
                      state === "done" && "bg-accent text-accent-foreground",
                      state === "current" && "bg-primary text-primary-foreground",
                      state === "todo" && "border border-border text-muted-foreground",
                    )}
                  >
                    {state === "done" ? <TickMark className="size-3.5" /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      "text-body-lg",
                      state === "current" ? "font-semibold text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {s.rail}
                    {state === "done" ? <span className="sr-only"> (done)</span> : null}
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-col gap-2 rounded-xl bg-muted p-4">
            <h2 className="text-body-lg font-semibold text-foreground">Why we ask</h2>
            <p className="text-body leading-body text-muted-foreground">{step.why}</p>
          </div>
          {ui === 0 ? (
            <div className="flex flex-col gap-2 px-1">
              <h2 className="text-body-lg font-semibold text-foreground">What you’ll need · about 10 minutes</h2>
              <NeededList />
            </div>
          ) : null}
        </aside>

        <main className="flex min-w-0 max-w-140 flex-1 flex-col gap-8 pb-6">
          <div className="flex flex-col gap-2">
            <p className="text-body font-semibold text-muted-foreground desktop:hidden">
              Step {ui + 1} of {STEPS.length} · {step.rail}
            </p>
            <h1
              id="kyb-flow-title"
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-page-sm font-bold leading-heading tracking-heading text-foreground outline-none desktop:text-page"
            >
              {step.title}
            </h1>
            <p className="text-lead leading-body text-muted-foreground">
              {step.key === "owners" && draft.businessType === "SoleTrader"
                ? "As a sole trader, add yourself as the owner with 100%."
                : step.sub}
            </p>
          </div>

          {changesRequested && (step.key === "documents" || step.key === "review") ? (
            <ChangesRequestedNotice notes={changesRequested.notes} findings={changesRequested.findings} />
          ) : null}

          {body}

          {w.error && !(step.key === "documents" && !w.docRows.length) ? <Notice tone="danger">{w.error}</Notice> : null}

          <div className="sticky bottom-0 -mx-4 mt-auto flex gap-3 border-t border-border bg-background px-4 py-3 desktop:static desktop:mx-0 desktop:mt-0 desktop:border-0 desktop:p-0">
            {ui > 0 ? (
              <Button variant="secondary" onClick={goBack} disabled={w.busy} className="flex-1 desktop:flex-none desktop:px-6">
                Back
              </Button>
            ) : null}
            <Button
              onClick={() => void goNext()}
              loading={w.busy || w.docsUploading}
              disabled={primaryDisabled}
              className="flex-2 desktop:flex-none desktop:px-8"
            >
              {primaryLabel}
            </Button>
          </div>
        </main>
      </div>
    </Shell>
  );
}

/** What compliance asked for, shown while the business fixes a returned verification. */
function ChangesRequestedNotice({ notes, findings }: { notes?: string | null; findings?: KybReviewFindings | null }) {
  const failed = normalizeKybReviewFindings(findings)?.items.filter((f) => f.result === "fail") ?? [];
  const note = notes?.trim();
  if (!failed.length && !note) return null;
  return (
    <section
      aria-labelledby="kyb-changes-title"
      className="flex flex-col gap-2 rounded-xl bg-warning-tint px-4 py-3 text-body-lg leading-body text-warning-text"
    >
      <h2 id="kyb-changes-title" className="m-0 font-semibold text-foreground">
        Compliance asked you to fix
      </h2>
      {failed.length ? (
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
          {failed.map((f) => (
            <li key={f.key}>
              <span className="font-semibold">{f.label || f.key}</span>
              {f.reason ? `: ${f.reason}` : null}
            </li>
          ))}
        </ul>
      ) : null}
      {note ? <p className="m-0 whitespace-pre-line">{note}</p> : null}
    </section>
  );
}

function ReviewSection({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-title font-bold tracking-title text-foreground">{title}</h2>
        <Button variant="link" onClick={onEdit} aria-label={`Edit ${title.toLowerCase()}`}>
          Edit
        </Button>
      </div>
      <dl className="divide-y divide-border">{children}</dl>
    </section>
  );
}

function NeededList({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-2", className)}>
      {NEEDED.map((item) => (
        <li key={item} className="flex gap-2 text-body leading-snug text-muted-foreground">
          <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-pill bg-subtle-foreground" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function Shell({
  scrollerRef,
  onClose,
  position,
  total,
  hideChrome,
  children,
}: {
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  position?: number;
  total?: number;
  hideChrome?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      ref={scrollerRef}
      data-slot="kyb-flow"
      data-screen-label="Business verification"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kyb-flow-title"
      className="fixed inset-0 z-100 flex flex-col overflow-y-auto bg-background font-body text-foreground"
    >
      <header className="sticky top-0 z-10 bg-background">
        <div className="flex items-center justify-between gap-3 px-3 py-2.5 desktop:px-8 desktop:py-4">
          <div className="flex items-center gap-3">
            <MbokaLogo size={28} />
            <span aria-hidden className="hidden h-5 w-px bg-border desktop:block" />
            <span className="hidden font-display text-body-lg font-bold text-foreground desktop:inline">Business verification</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification"
            className="flex size-11 cursor-pointer items-center justify-center rounded-pill bg-muted text-foreground outline-none focus-visible:shadow-focus"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {hideChrome || !position || !total ? null : (
          <div
            role="progressbar"
            aria-label="Verification progress"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={position}
            className="h-0.75 bg-muted"
          >
            <div
              className="h-full bg-primary transition-[width] duration-250 ease-standard motion-reduce:transition-none"
              style={{ width: `${Math.round((position / total) * 100)}%` }}
            />
          </div>
        )}
      </header>
      {children}
    </div>
  );
}

export type { KybWizardView };
