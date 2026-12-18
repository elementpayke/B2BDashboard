import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * "What happens next" after a KYB submission. Step 2 sets the expectation
 * that compliance may ask for more, so a "changes requested" result isn't a surprise.
 */
export function NextSteps({ className }: { className?: string }) {
  const steps: { title: string; body?: string }[] = [
    { title: "We check your details and documents." },
    {
      title: "We may ask for more.",
      body: "If anything is missing or unclear, we’ll ask for more details or a new document. You’ll see it on Home, and you only fix what we ask for.",
    },
    { title: "Once approved, your accounts open." },
  ];
  return (
    <section
      data-slot="kyb-next-steps"
      aria-labelledby="kyb-next-steps-title"
      className={cn("flex flex-col gap-3.5 rounded-xl border border-border bg-card p-4 text-left", className)}
    >
      <h2 id="kyb-next-steps-title" className="font-display text-lead font-bold text-foreground">
        What happens next
      </h2>
      <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
        {steps.map((s, i) => (
          <li key={s.title} className="flex items-start gap-3">
            <span
              aria-hidden
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-pill font-display text-dense font-bold",
                i === 0 ? "bg-accent text-accent-foreground" : "border border-border text-muted-foreground",
              )}
            >
              {i + 1}
            </span>
            <p className="m-0 text-body-lg leading-body text-foreground">
              {s.body ? <strong className="font-semibold">{s.title} </strong> : s.title}
              {s.body ? <span className="text-muted-foreground">{s.body}</span> : null}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
