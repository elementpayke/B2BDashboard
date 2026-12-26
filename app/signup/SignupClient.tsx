"use client";

import { useRouter } from "next/navigation";
import { authApi } from "@/lib/services/auth";
import { ApiRequestError } from "@/lib/apiClient";
import { stashVerifyEmail } from "@/lib/auth/verifyHandoff";
import { SignupScreen, type SignupInput } from "@/features/auth/SignupScreen";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

async function submit(input: SignupInput): Promise<void> {
  try {
    await authApi.signup(
      input.businessName,
      input.email,
      input.password,
      input.country,
      input.turnstileToken,
    );
  } catch (err) {
    // Only Mboka's own messages are shown; anything else gets a generic line.
    throw new Error(err instanceof ApiRequestError ? err.message : "Unable to create your account.");
  }
}

/** Wires the signup screen to app/api/auth/signup and the verify-email handoff. */
export default function SignupClient() {
  const router = useRouter();
  return (
    <SignupScreen
      submit={submit}
      turnstileSiteKey={TURNSTILE_SITE_KEY}
      onCreated={(email) => {
        stashVerifyEmail(email);
        router.push("/verify-email");
      }}
    />
  );
}
