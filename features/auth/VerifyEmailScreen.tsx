"use client";

import * as React from "react";
import Link from "next/link";
import MbokaLogo from "@/components/brand/MbokaLogo";
import { Button } from "@/components/ui/Button";
import { CodeInput } from "@/components/ui/CodeInput";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { AuthBackdrop } from "./AuthBackdrop";

/** Mboka's email codes: 6 characters from A–Z (no I/O) and 2–9. */
export const EMAIL_CODE_LENGTH = 6;
/** Matches backend EMAIL_VERIFICATION_COOLDOWN_SECONDS (default 60s). */
export const RESEND_COOLDOWN_SECONDS = 60;

export type VerifyEmailScreenProps = {
  /** Email handed over from signup or a link; empty means ask for it. */
  initialEmail?: string;
  /** Code from an emailed link. With an email too, it verifies on load. */
  initialCode?: string;
  /** Verifies the code. Throw an Error whose message is safe to show. */
  verify: (email: string, code: string) => Promise<void>;
  /** Sends a fresh code. Throw an Error whose message is safe to show. */
  resend: (email: string) => Promise<void>;
  /** Called with the verified email. */
  onVerified?: (email: string) => void;
};

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden className="size-6">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M4 7l8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden className="size-6">
      <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Shell({ children, labelledBy }: { children: React.ReactNode; labelledBy: string }) {
  return (
    <main
      data-slot="verify-email-screen"
      className="relative flex min-h-dvh items-center justify-center bg-background px-4 py-10 font-body text-foreground"
    >
      <AuthBackdrop />
      <section
        aria-labelledby={labelledBy}
        className="relative z-10 flex w-full max-w-md flex-col gap-5 rounded-3xl border border-border bg-card p-6 shadow-modal desktop:p-8"
      >
        <header className="flex items-center">
          <MbokaLogo size={24} />
        </header>
        {children}
      </section>
    </main>
  );
}

/** Step after signup: enter the code Mboka emailed, then sign in. */
export function VerifyEmailScreen({
  initialEmail = "",
  initialCode = "",
  verify,
  resend,
  onVerified,
}: VerifyEmailScreenProps) {
  const [email, setEmail] = React.useState(initialEmail.trim());
  const [editingEmail, setEditingEmail] = React.useState(!initialEmail.trim());
  const [code, setCode] = React.useState(initialCode.trim().toUpperCase());
  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const runVerify = React.useCallback(
    async (nextEmail: string, nextCode: string) => {
      const e = nextEmail.trim();
      if (inFlight.current) return;
      if (!e) {
        setEditingEmail(true);
        setError("Enter the email you signed up with.");
        return;
      }
      if (nextCode.length !== EMAIL_CODE_LENGTH) {
        setError(`Enter all ${EMAIL_CODE_LENGTH} characters of the code.`);
        return;
      }
      inFlight.current = true;
      setError(null);
      setInfo(null);
      setSubmitting(true);
      try {
        await verify(e, nextCode);
        setVerifiedEmail(e);
        onVerified?.(e);
      } catch (err) {
        setError(err instanceof Error && err.message ? err.message : "Verification failed.");
      } finally {
        inFlight.current = false;
        setSubmitting(false);
      }
    },
    [verify, onVerified],
  );

  // A link that carries both email and code verifies straight away, once.
  const autoTried = React.useRef(false);
  React.useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    const e = initialEmail.trim();
    const c = initialCode.trim().toUpperCase();
    // Kicking off the request is the side effect; its loading state follows.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (e && c.length === EMAIL_CODE_LENGTH) void runVerify(e, c);
  }, [initialEmail, initialCode, runVerify]);

  async function onResend() {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setEditingEmail(true);
      setError("Enter your email address to resend the code.");
      return;
    }
    setResending(true);
    try {
      await resend(email.trim());
      setCode("");
      setInfo("If that email is waiting for verification, a new code is on its way. Check spam too.");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Unable to resend the code.");
    } finally {
      setResending(false);
    }
  }

  if (verifiedEmail) {
    return (
      <Shell labelledBy="verify-done-title">
        <span className="flex size-12 items-center justify-center rounded-pill bg-success-tint text-primary">
          <CheckIcon />
        </span>
        <div className="flex flex-col gap-1">
          <h1 id="verify-done-title" className="font-display text-headline font-bold tracking-heading">
            Email verified
          </h1>
          <p className="text-body text-muted-foreground">
            <span className="font-semibold text-foreground">{verifiedEmail}</span> is confirmed. Sign in to
            continue setting up your business.
          </p>
        </div>
        <Button asChild block>
          <Link href={`/login?email=${encodeURIComponent(verifiedEmail)}`}>Continue to sign in</Link>
        </Button>
      </Shell>
    );
  }

  const resendDisabled = resending || submitting || cooldown > 0;

  return (
    <Shell labelledBy="verify-title">
      <span className="flex size-12 items-center justify-center rounded-pill bg-accent text-primary">
        <MailIcon />
      </span>

      <div className="flex flex-col gap-1">
        <h1 id="verify-title" className="font-display text-headline font-bold tracking-heading">
          Check your email
        </h1>
        {editingEmail ? (
          <p className="text-body text-muted-foreground">
            Enter the email you signed up with and the {EMAIL_CODE_LENGTH}-character code we sent to it.
          </p>
        ) : (
          <p className="text-body text-muted-foreground">
            We sent a {EMAIL_CODE_LENGTH}-character code to{" "}
            <span className="break-all font-semibold text-foreground">{email}</span>.{" "}
            <button
              type="button"
              onClick={() => setEditingEmail(true)}
              className="cursor-pointer font-bold text-link underline underline-offset-4 outline-none focus-visible:shadow-focus"
            >
              Change
            </button>
          </p>
        )}
      </div>

      {error ? (
        <p role="alert" className="rounded-md bg-destructive-tint px-3.5 py-2.5 text-body font-semibold text-destructive-text">
          {error}
        </p>
      ) : null}
      {info ? (
        <p role="status" className="rounded-md bg-info-tint px-3.5 py-2.5 text-body text-foreground">
          {info}
        </p>
      ) : null}

      <form
        aria-label="Verify email"
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void runVerify(email, code);
        }}
      >
        {editingEmail ? (
          <Field label="Work email">
            <Input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
          </Field>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <span aria-hidden className="text-label font-bold uppercase tracking-label text-subtle-foreground">
            Verification code
          </span>
          <CodeInput
            label="Verification code"
            charset="alphanumeric"
            length={EMAIL_CODE_LENGTH}
            value={code}
            onChange={(next) => {
              setCode(next);
              if (error) setError(null);
            }}
            onComplete={(full) => void runVerify(email, full)}
            disabled={submitting}
            invalid={Boolean(error)}
            autoFocus={!editingEmail}
          />
        </div>

        <Button type="submit" block loading={submitting} disabled={code.length !== EMAIL_CODE_LENGTH}>
          {submitting ? "Verifying…" : "Verify email"}
        </Button>
      </form>

      <p className="border-t border-border pt-4 text-center text-body text-muted-foreground">
        Didn&apos;t get it?{" "}
        <button
          type="button"
          onClick={onResend}
          disabled={resendDisabled}
          className="cursor-pointer font-bold text-link underline underline-offset-4 outline-none focus-visible:shadow-focus disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
        >
          {resending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </p>
    </Shell>
  );
}

/** Placeholder card while the handoff is read (and the Suspense fallback). */
export function VerifyEmailFallback() {
  return (
    <main
      data-slot="verify-email-loading"
      aria-busy="true"
      aria-label="Loading verification"
      className="flex min-h-dvh items-center justify-center bg-background px-4"
    >
      <div className="h-96 w-full max-w-md animate-pulse rounded-3xl border border-border bg-card motion-reduce:animate-none" />
    </main>
  );
}
