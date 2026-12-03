"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authApi } from "@/lib/services/auth";
import { ApiRequestError } from "@/lib/apiClient";
import {
  clearVerifyHandoff,
  readVerifyHandoff,
  stashVerifyEmail,
  takeHashVerifyParams,
  takeQueryVerifyParams,
} from "@/lib/auth/verifyHandoff";
import { VerifyEmailFallback, VerifyEmailScreen } from "@/features/auth/VerifyEmailScreen";

type Handoff = { email: string; code: string };

/** Only Mboka's own messages reach the user; anything else gets `fallback`. */
function safeError(err: unknown, fallback: string): Error {
  return new Error(err instanceof ApiRequestError ? err.message : fallback);
}

async function verify(email: string, code: string): Promise<void> {
  try {
    await authApi.verifyEmail(email, code);
  } catch (err) {
    throw safeError(err, "Verification failed.");
  }
  clearVerifyHandoff();
  stashVerifyEmail(email);
}

async function resend(email: string): Promise<void> {
  try {
    await authApi.resendVerification(email);
  } catch (err) {
    throw safeError(err, "Unable to resend the code.");
  }
}

/**
 * Collects the email/code handoff, then renders the screen. Everything is read
 * in an effect, never during render: sessionStorage doesn't exist on the
 * server, so reading it in render left the email blank after a full reload.
 */
export default function VerifyEmailClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [handoff, setHandoff] = useState<Handoff | null>(null);

  useEffect(() => {
    // Prefer the fragment (BFF GET redirect), then the legacy query string,
    // then whatever signup stashed in sessionStorage.
    const fromHash = takeHashVerifyParams();
    const fromQuery = takeQueryVerifyParams(searchParams);
    const stored = readVerifyHandoff();
    const link = fromHash.stripped ? fromHash : fromQuery.stripped ? fromQuery : null;
    const next = link
      ? { email: link.email || stored.email, code: link.code }
      : {
          email: fromQuery.email || fromHash.email || stored.email,
          code: fromQuery.code || fromHash.code || stored.code,
        };
    if (fromQuery.stripped) router.replace("/verify-email", { scroll: false });
    // One-shot import of browser-only state; there is nothing to subscribe to.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHandoff(next);
  }, [searchParams, router]);

  if (!handoff) return <VerifyEmailFallback />;
  return (
    <VerifyEmailScreen
      initialEmail={handoff.email}
      initialCode={handoff.code}
      verify={verify}
      resend={resend}
    />
  );
}
