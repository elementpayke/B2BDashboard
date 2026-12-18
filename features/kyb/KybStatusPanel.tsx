"use client";
import * as React from "react";
import { TickMark } from "@/components/patterns/flow";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  KYB_MIN_UBO_OWNERSHIP,
  normalizeKybReviewFindings,
  type KybReviewFindings,
} from "@/lib/services/kyb";
import { cn } from "@/lib/utils";
import { NextSteps } from "./NextSteps";

export type KybStatusPanelProps = {
  /** KYB status from /auth/me; undefined while loading. */
  status: string | null | undefined;
  loading?: boolean;
  /** Opens the KYB wizard (start, continue, or fix and resubmit). */
  onStart?: () => void;
  actionLabel?: string;
  reviewerNotes?: string | null;
  /** Pass/fail checks from compliance; only shown when changes are requested. */
  reviewFindings?: KybReviewFindings | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
};

const NEEDED = [
  "Certificate of incorporation",
  "Memorandum and articles of association",
  "Proof of business address from the last 3 months",
  `ID and home address for each owner with ${KYB_MIN_UBO_OWNERSHIP}% or more`,
];

function shortDate(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("flex flex-col gap-4 rounded-2xl border border-border bg-card p-5", className)}>{children}</section>;
}

function Heading({ title, sub }: { title: string; sub?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h2 id="kyb-status-title" className="font-display text-headline font-bold leading-heading tracking-title text-foreground">
        {title}
      </h2>
      {sub ? <p className="m-0 text-lead leading-body text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-4 border-t border-border text-body-lg first:border-t-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 text-right text-foreground">{children}</dd>
    </div>
  );
}

/**
 * Verification page: one panel per KYB status. "Changes requested" (rejected)
 * lists each failed check with compliance's reason, keeps passed checks out of
 * the way, and sends the business back into the wizard to fix and resubmit.
 */
export default function KybStatusPanel(p: KybStatusPanelProps) {
  const status = p.loading ? undefined : p.status || "pending";
  const notes = p.reviewerNotes?.trim() || null;
  const findings = normalizeKybReviewFindings(p.reviewFindings);
  const failed = findings?.items.filter((f) => f.result === "fail") ?? [];
  const passed = findings?.items.filter((f) => f.result === "pass") ?? [];
  const submitted = shortDate(p.submittedAt);
  const reviewed = shortDate(p.reviewedAt);

  let body: React.ReactNode;

  if (status == null) {
    body = (
      <Panel>
        <p className="sr-only" role="status">
          Loading your verification status
        </p>
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-12 w-44 rounded-lg" />
      </Panel>
    );
  } else if (status === "approved") {
    body = (
      <Panel>
        <Badge tone="success" className="self-start">
          Verified
        </Badge>
        <Heading title="Your business is verified" sub="Accounts and payouts are unlocked." />
        {reviewed ? (
          <dl className="m-0">
            <Fact label="Approved">{reviewed}</Fact>
          </dl>
        ) : null}
      </Panel>
    );
  } else if (status === "submitted") {
    body = (
      <div className="flex max-w-140 flex-col gap-4">
        <Panel>
          <Badge tone="warning" className="self-start">
            In review
          </Badge>
          <Heading
            title="Submitted for review"
            sub="Review usually takes 1–2 business days. Accounts unlock as soon as you’re approved."
          />
          {submitted ? (
            <dl className="m-0">
              <Fact label="Submitted">{submitted}</Fact>
            </dl>
          ) : null}
        </Panel>
        <NextSteps />
      </div>
    );
  } else if (status === "rejected" || status === "expired") {
    const expired = status === "expired";
    const title = expired ? "Your verification expired" : "We need a few changes";
    const sub = expired
      ? "Start again with fresh documents. We’ll keep the details you already entered."
      : failed.length
        ? `Fix ${failed.length === 1 ? "this" : `these ${failed.length} things`}, then send your verification back. Everything else you sent is kept.`
        : "Update what compliance asked for below, then send your verification back. Everything else you sent is kept.";
    body = (
      <div className="grid items-start gap-6 desktop:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4" aria-label="Review details">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <Badge tone={expired ? "warning" : "danger"} className="self-start">
              {expired ? "Expired" : "Changes requested"}
            </Badge>
            {submitted || reviewed || findings ? (
              <dl className="m-0">
                {submitted ? <Fact label="Submitted">{submitted}</Fact> : null}
                {reviewed ? <Fact label="Reviewed">{reviewed}</Fact> : null}
                {findings && failed.length ? (
                  <Fact label="To fix">
                    {failed.length} of {findings.items.length} checks
                  </Fact>
                ) : null}
              </dl>
            ) : null}
          </div>
          {notes ? (
            <div className="flex flex-col gap-1.5 rounded-xl bg-muted p-4">
              <h3 className="m-0 text-body-lg font-semibold text-foreground">Note from compliance</h3>
              <p className="m-0 whitespace-pre-line text-body leading-body text-muted-foreground">{notes}</p>
            </div>
          ) : null}
        </aside>

        <div className="flex min-w-0 max-w-140 flex-col gap-5">
          <Heading title={title} sub={sub} />

          {failed.length ? (
            <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-label="To fix">
              {failed.map((f) => (
                <li key={f.key} className="flex flex-col gap-2 rounded-xl border border-destructive bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-lead font-semibold text-foreground">{f.label || f.key}</span>
                    <Badge tone="danger">To fix</Badge>
                  </div>
                  {f.reason ? <p className="m-0 text-body leading-body text-muted-foreground">{f.reason}</p> : null}
                </li>
              ))}
            </ul>
          ) : null}

          {passed.length ? (
            <details className="group rounded-xl border border-border bg-card">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-body-lg text-muted-foreground outline-none focus-visible:shadow-focus">
                {passed.length === 1 ? "1 check passed" : `${passed.length} checks passed`}
                <span aria-hidden className="transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none">
                  ▾
                </span>
              </summary>
              <ul className="m-0 list-none px-4 pb-2" aria-label="Passed">
                {passed.map((f) => (
                  <li key={f.key} className="flex min-h-10 items-center justify-between gap-3 border-t border-border text-body-lg">
                    <span className="text-foreground">{f.label || f.key}</span>
                    <Badge tone="success">Passed</Badge>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {p.onStart ? (
            <div className="flex flex-col gap-2 desktop:flex-row desktop:items-center desktop:gap-4">
              <Button onClick={p.onStart} className="desktop:px-8">
                {p.actionLabel || (expired ? "Start again" : "Fix and resubmit")}
              </Button>
              <p className="m-0 text-body text-muted-foreground">Your earlier details and documents open ready to update.</p>
            </div>
          ) : null}
        </div>
      </div>
    );
  } else {
    body = (
      <Panel className="max-w-140">
        <Heading
          title="Verify your business"
          sub="Takes about 10 minutes. Accounts and payouts unlock once compliance approves your business."
        />
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-body-lg font-semibold text-foreground">What you’ll need</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {NEEDED.map((item) => (
              <li key={item} className="flex items-start gap-2 text-body leading-snug text-muted-foreground">
                <TickMark className="mt-0.5 size-3.5 shrink-0 text-accent-foreground" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        {p.onStart ? (
          <Button onClick={p.onStart} className="self-start px-8">
            {p.actionLabel || "Start verification"}
          </Button>
        ) : null}
      </Panel>
    );
  }

  return (
    <div data-slot="kyb-status" data-screen-label="Verification" className="w-full font-body text-foreground">
      {body}
    </div>
  );
}
