import { redirect } from "next/navigation";

/** Old unlisted signup link, kept working for invites already sent. */
export default function OldSignupPage() {
  redirect("/signup");
}
