import type { ComponentProps, ReactNode } from "react";
import MbokaLogo from "@/components/brand/MbokaLogo";
import { cn } from "@/lib/utils";
import { AuthBackdrop } from "./AuthBackdrop";

/**
 * Shared frame for the auth screens (sign up, log in): the brand backdrop,
 * the centred card and its header, so every auth page looks like one product.
 */
export function AuthShell({ children, slot = "auth-shell" }: { children: ReactNode; slot?: string }) {
  return (
    <main
      data-slot={slot}
      className="relative flex min-h-dvh items-center justify-center bg-background px-4 py-10 font-body text-foreground"
    >
      <AuthBackdrop />
      {children}
    </main>
  );
}

const CARD =
  "relative z-10 flex w-full max-w-md flex-col gap-4 rounded-3xl border border-border bg-card p-6 shadow-modal desktop:p-8";

/** The auth card as a form. */
export function AuthFormCard({ className, ...props }: ComponentProps<"form">) {
  return <form className={cn(CARD, className)} {...props} />;
}

/** The auth card as a plain container (loading placeholders). */
export function AuthCard({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn(CARD, className)} {...props} />;
}

/** Logo, title and one line of context at the top of an auth card. */
export function AuthHeader({ title, subtitle, titleId }: { title: string; subtitle?: ReactNode; titleId?: string }) {
  return (
    <>
      <header className="flex items-center">
        <MbokaLogo size={24} />
      </header>
      <div className="flex flex-col gap-1">
        <h1 id={titleId} className="font-display text-headline font-bold tracking-heading">
          {title}
        </h1>
        {subtitle ? <p className="text-body text-muted-foreground">{subtitle}</p> : null}
      </div>
    </>
  );
}
