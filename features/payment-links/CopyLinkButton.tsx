"use client";

import { useEffect, useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/Button";
import { copyText } from "@/lib/clipboard";

/** Copies a payment link URL and confirms with "Copied" for a moment. */
export function CopyLinkButton({ url, label = "Copy link", ...props }: { url: string; label?: string } & Omit<ButtonProps, "onClick" | "children">) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const t = window.setTimeout(() => setState("idle"), 2000);
    return () => window.clearTimeout(t);
  }, [state]);

  return (
    <Button
      {...props}
      onClick={async (event) => {
        event.stopPropagation();
        setState((await copyText(url)) ? "copied" : "failed");
      }}
    >
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Couldn’t copy" : label}</span>
    </Button>
  );
}
