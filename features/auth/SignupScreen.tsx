"use client";

import * as React from "react";
import Link from "next/link";
import MbokaLogo from "@/components/brand/MbokaLogo";
import Turnstile from "@/components/auth/Turnstile";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Flag } from "@/components/patterns/flow";
import { passwordRequirements, validatePassword } from "@/lib/auth/passwordPolicy";
import { ISO_COUNTRIES } from "@/lib/data/isoCountries";
import { cn } from "@/lib/utils";
import { AuthBackdrop } from "./AuthBackdrop";

/** Round flag art from the same CDN the money screens use. */
function countryFlagUrl(code: string): string {
  return `https://flagcdn.com/w80/${code.toLowerCase()}.png`;
}

/** Every ISO 3166-1 country, A–Z by name. Mboka's signup stores whichever code is sent. */
const SIGNUP_COUNTRIES = [...ISO_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));

/** Exactly what Mboka's SignupBusinessIn accepts (besides the captcha). */
export type SignupInput = {
  businessName: string;
  country: string;
  email: string;
  password: string;
  turnstileToken?: string;
};

export type SignupScreenProps = {
  /** Creates the account. Throw an Error whose message is safe to show. */
  submit: (input: SignupInput) => Promise<void>;
  /** Called with the trimmed email once the verification code is sent. */
  onCreated: (email: string) => void;
  /** Cloudflare Turnstile site key; empty disables the challenge (local dev). */
  turnstileSiteKey?: string;
};

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden className="size-5">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
      {off ? <path d="M3 3l18 18" strokeLinecap="round" /> : null}
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className="size-4">
      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** One line under the password: the next rule to meet, or a tick when all pass. */
function PasswordHint({ password }: { password: string }) {
  const requirements = passwordRequirements(password);
  const next = requirements.find((r) => !r.met);
  if (!password) return <>At least 12 characters, with upper and lower case, a number and a symbol.</>;
  if (!next) {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-primary">
        <span aria-hidden>✓</span> Strong password
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <span aria-hidden>○</span> {next.label}
    </span>
  );
}

/** Public business signup. Next stop is /verify-email; KYB happens later, in the dashboard. */
export function SignupScreen({ submit, onCreated, turnstileSiteKey = "" }: SignupScreenProps) {
  const [businessName, setBusinessName] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const [countryError, setCountryError] = React.useState<string | null>(null);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const turnstileBlocked = Boolean(turnstileSiteKey) && !turnstileToken;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const cError = country ? null : "Select the country where your business is registered.";
    const pError = validatePassword(password);
    setCountryError(cError);
    setPasswordError(pError);
    if (cError || pError) return;

    setSubmitting(true);
    try {
      const trimmedEmail = email.trim();
      await submit({
        businessName: businessName.trim(),
        country,
        email: trimmedEmail,
        password,
        turnstileToken: turnstileToken ?? undefined,
      });
      onCreated(trimmedEmail);
    } catch (err) {
      setFormError(err instanceof Error && err.message ? err.message : "Unable to create your account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      data-slot="signup-screen"
      className="relative flex min-h-dvh items-center justify-center bg-background px-4 py-10 font-body text-foreground"
    >
      <AuthBackdrop />

      <form
        onSubmit={onSubmit}
        aria-labelledby="signup-title"
        className="relative z-10 flex w-full max-w-md flex-col gap-4 rounded-3xl border border-border bg-card p-6 shadow-modal desktop:p-8"
      >
        <header className="flex items-center">
          <MbokaLogo size={24} />
        </header>

        <div className="flex flex-col gap-1">
          <h1 id="signup-title" className="font-display text-headline font-bold tracking-heading">
            Open a business account
          </h1>
          <p className="text-body text-muted-foreground">
            For limited companies, sole traders and partnerships.
          </p>
          <p className="text-caption text-subtle-foreground">
            Free to open. Next: confirm your email, then verify your business. Review usually takes 2 to 3 business
            days, and your account details are ready within minutes of approval.
          </p>
        </div>

        {formError ? (
          <p role="alert" className="rounded-md bg-destructive-tint px-3.5 py-2.5 text-body font-semibold text-destructive-text">
            {formError}
          </p>
        ) : null}

        <Field label="Registered business name" hint="As shown on your registration certificate.">
          <Input
            required
            minLength={2}
            maxLength={255}
            autoComplete="organization"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Amani Traders Ltd"
          />
        </Field>

        <Field label="Country of registration" error={countryError}>
          {(a11y) => (
            <div className="relative">
              {country ? (
                <Flag
                  url={countryFlagUrl(country)}
                  className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2"
                />
              ) : null}
              <select
                {...a11y}
                required
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setCountryError(null);
                }}
                className={cn(
                  "h-12 w-full cursor-pointer appearance-none rounded-md border border-input bg-input-background pr-10 text-title text-foreground desktop:text-lead",
                  "outline-none transition-[border-color,box-shadow] duration-150 ease-standard",
                  "focus-visible:border-ring focus-visible:shadow-focus aria-invalid:border-destructive",
                  country ? "pl-11" : "pl-3.5 text-muted-foreground",
                )}
              >
                <option value="">Select country</option>
                {SIGNUP_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                <ChevronIcon />
              </span>
            </div>
          )}
        </Field>

        <Field label="Work email" hint="We'll email you a code to confirm it.">
          <Input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
          />
        </Field>

        <Field
          label="Password"
          error={passwordError}
          hint={
            <span aria-live="polite">
              <PasswordHint password={password} />
            </span>
          }
        >
          {(a11y) => (
            <div className="relative">
              <Input
                {...a11y}
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setPasswordError(null);
                }}
                placeholder="Create a strong password"
                className="pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-0.5 top-0.5 flex size-11 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:shadow-focus"
              >
                <EyeIcon off={showPassword} />
              </button>
            </div>
          )}
        </Field>

        <Turnstile siteKey={turnstileSiteKey} onToken={setTurnstileToken} />

        <Button type="submit" block loading={submitting} disabled={turnstileBlocked}>
          {submitting ? "Creating account…" : "Create account"}
          {submitting ? null : <ArrowIcon />}
        </Button>

        <p className="border-t border-border pt-4 text-center text-body text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-bold text-link underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </form>
    </main>
  );
}
