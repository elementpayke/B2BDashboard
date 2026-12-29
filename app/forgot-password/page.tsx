"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authApi } from "@/lib/services/auth";
import { ApiRequestError } from "@/lib/apiClient";
import Turnstile from "@/components/auth/Turnstile";
import {
  AUTH_INK,
  authPageStyle,
  authCardStyle,
  authTitleStyle,
  authSubtitleStyle,
  authLabelStyle,
  authInputStyle,
  authInputErrorStyle,
  authButtonStyle,
  authButtonStateStyle,
  authErrorStyle,
  authSuccessStyle,
  authLinkStyle,
  authFooterStyle,
  authHintStyle,
  authFieldRowStyle,
} from "@/components/auth/authStyles";
import AuthBrand from "@/components/brand/AuthBrand";
import { stashResetEmail } from "@/lib/auth/resetHandoff";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

function forgotPasswordErrorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) return err.message;
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return "The request took too long. Please try again.";
  }
  if (err instanceof TypeError) {
    return "Unable to reach the server. Check your connection and try again.";
  }
  return "Unable to request a password reset. Please try again.";
}

export default function ForgotPasswordPage() {
  const router = useRouter();
  const errorId = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // Each submit spends the token, so a retry needs a fresh challenge.
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const turnstileBlocked = Boolean(TURNSTILE_SITE_KEY) && !turnstileToken;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await authApi.forgotPassword(email, turnstileToken ?? undefined);
      setSubmitted(true);
    } catch (err) {
      setError(forgotPasswordErrorMessage(err));
    } finally {
      setSubmitting(false);
      setTurnstileResetKey((key) => key + 1);
    }
  }

  if (submitted) {
    return (
      <div style={authPageStyle}>
        <div style={authCardStyle} role="status" aria-live="polite">
          <AuthBrand />
          <header>
            <h1 style={authTitleStyle}>Check your inbox</h1>
            <p style={authSubtitleStyle}>
              If an account exists for{" "}
              <span style={{ color: AUTH_INK, fontWeight: 700 }}>{email.trim() || "this email"}</span>
              , we&apos;ve sent a password reset code. It may take a minute to arrive.
            </p>
          </header>

          <div style={authSuccessStyle}>
            Use the code from your email on the next screen. The code expires for your security.
          </div>

          <button
            type="button"
            style={authButtonStyle}
            onClick={() => {
              stashResetEmail(email);
              router.push("/reset-password");
            }}
          >
            Enter reset code
          </button>

          <p style={{ ...authFooterStyle, margin: 0 }}>
            <Link href="/login" style={authLinkStyle}>
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    );
  }

  const inputStyle = error ? authInputErrorStyle : authInputStyle;

  return (
    <div style={authPageStyle}>
      <form style={authCardStyle} onSubmit={onSubmit} aria-busy={submitting}>
        <header>
          <AuthBrand />
          <h1 style={authTitleStyle}>Reset your password</h1>
          <p style={authSubtitleStyle}>
            Enter your work email and we&apos;ll send a one-time reset code.
          </p>
        </header>

        {error ? (
          <div id={errorId} role="alert" style={authErrorStyle}>
            {error}
          </div>
        ) : null}

        <div style={authFieldRowStyle}>
          <label htmlFor="forgot-email" style={authLabelStyle}>
            Work email
          </label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError(null);
            }}
            style={inputStyle}
            placeholder="name@company.com"
            disabled={submitting}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
        </div>

        <Turnstile siteKey={TURNSTILE_SITE_KEY} onToken={setTurnstileToken} resetKey={turnstileResetKey} />

        <button
          type="submit"
          style={authButtonStateStyle(submitting || turnstileBlocked)}
          disabled={submitting || turnstileBlocked}
        >
          {submitting ? "Sending…" : "Send reset code"}
        </button>

        {submitting ? (
          <p role="status" aria-live="polite" style={authHintStyle}>
            This can take a few seconds…
          </p>
        ) : (
          <p style={authHintStyle}>We&apos;ll only send a code if an account matches this email.</p>
        )}

        <p style={{ ...authFooterStyle, margin: 0 }}>
          Remember your password?{" "}
          <Link href="/login" style={authLinkStyle}>
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
