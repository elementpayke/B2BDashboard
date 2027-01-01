"use client";
import * as React from "react";
import { Button } from "@/components/ui/Button";
import { normalizeKybReviewFindings, type KybReviewFindings } from "@/lib/services/kyb";
import { cn } from "@/lib/utils";

export type KybHomeBannerProps = {
  /** KYB status from /auth/me. Nothing renders while unknown or once approved. */
  status: string | null | undefined;
  /** Opens the KYB wizard (not started, in progress, expired). */
  onStart?: () => void;
  /** Opens the Verification page, where requested changes are listed. */
  onSeeChanges?: () => void;
  actionLabel?: string;
  reviewFindings?: KybReviewFindings | null;
};

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden className="size-4.5">
      <path d="M12 8v5M12 16.5v.5" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

/** Home banner for unverified businesses: what's blocking accounts and the one next step. */
export default function KybHomeBanner(p: KybHomeBannerProps) {
  const status = p.status;
  if (!status || status === "approved") return null;

  const failed = normalizeKybReviewFindings(p.reviewFindings)?.items.filter((f) => f.result === "fail").length ?? 0;

  let title: string;
  let body: string;
  let action: { label: string; onClick?: () => void } | null;
  if (status === "rejected") {
    title = "We need a few changes";
    body = failed
      ? `Compliance reviewed your verification and needs ${failed === 1 ? "1 thing" : `${failed} things`} before your accounts can open.`
      : "Compliance reviewed your verification and needs a few changes before your accounts can open.";
    action = { label: "See what to fix", onClick: p.onSeeChanges };
  } else if (status === "expired") {
    title = "Your verification expired";
    body = "Start again with fresh documents to open your accounts.";
    action = { label: p.actionLabel || "Start again", onClick: p.onStart };
  } else if (status === "submitted") {
    title = "Verification in review";
    body = "Review usually takes 1–2 business days. If we need anything else, it will show here.";
    action = null;
  } else {
    title = "Verify your business to open accounts";
    body = "Takes about 10 minutes. Have your registration documents and owners’ IDs ready.";
    action = { label: p.actionLabel || "Start verification", onClick: p.onStart };
  }

  return (
    <section
      data-slot="kyb-home-banner"
      role="status"
      aria-live="polite"
      aria-labelledby="kyb-home-banner-title"
      className="flex flex-col gap-3 rounded-2xl bg-warning-tint p-4 font-body desktop:flex-row desktop:items-center desktop:gap-4"
    >
      <div className="flex flex-1 items-start gap-3">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-card text-warning-text">
          <AlertIcon />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="kyb-home-banner-title" className="m-0 font-display text-title font-bold text-foreground">
            {title}
          </h2>
          <p className="m-0 text-body-lg leading-body text-warning-text">{body}</p>
        </div>
      </div>
      {action?.onClick ? (
        <Button onClick={action.onClick} className={cn("desktop:shrink-0 desktop:px-6")}>
          {action.label}
        </Button>
      ) : null}
    </section>
  );
}
