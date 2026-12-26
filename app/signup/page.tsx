import type { Metadata } from "next";
import SignupClient from "./SignupClient";

export const metadata: Metadata = {
  title: "Open a business account",
  description: "Open a Mboka business account for your limited company, sole trader or partnership.",
};

/** Public business signup. The form posts to app/api/auth/signup. */
export default function SignupPage() {
  return <SignupClient />;
}
