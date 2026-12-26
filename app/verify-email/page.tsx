import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmailFallback } from "@/features/auth/VerifyEmailScreen";
import VerifyEmailClient from "./VerifyEmailClient";

export const metadata: Metadata = {
  title: "Verify your email",
  robots: { index: false, follow: false },
};

/** Step after signup. The client reads the email/code handoff and verifies. */
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<VerifyEmailFallback />}>
      <VerifyEmailClient />
    </Suspense>
  );
}
