"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export type ToastProps = {
  /** Short outcome, e.g. "Card created". */
  title: string;
  /** One line of detail, e.g. the card name and last four. */
  description?: string;
  /**
   * `success` follows the brand rule: settled / done is indigo, never green
   * (green `positive` is reserved for incoming money).
   */
  tone?: "success" | "error";
  /** Auto-dismiss after this many ms. 0 keeps it until closed. */
  duration?: number;
  /** One follow-up, e.g. Undo after a delete. Clicking it also dismisses the toast. */
  action?: { label: string; onClick: () => void };
  onDismiss: () => void;
};

/**
 * Transient confirmation pinned to the top of the viewport, above modals.
 * Rendered into <body> through a portal.
 * Announced politely to screen readers; dismisses itself, and pauses while
 * hovered or focused so it can be read.
 */
export function Toast({ title, description, tone = "success", duration = 4000, action, onDismiss }: ToastProps) {
  const [paused, setPaused] = React.useState(false);
  const dismissRef = React.useRef(onDismiss);
  React.useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  React.useEffect(() => {
    if (!duration || paused) return;
    const timer = window.setTimeout(() => dismissRef.current(), duration);
    return () => window.clearTimeout(timer);
  }, [duration, paused]);

  const toast = (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      data-slot="toast"
      data-tone={tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="fixed inset-x-4 top-4 z-130 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-border bg-card p-3 pr-2 text-foreground shadow-float"
    >
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-pill",
          tone === "error" ? "bg-destructive-tint text-destructive-text" : "bg-success-tint text-success",
        )}
      >
        {tone === "error" ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M12 8v5M12 16.5v.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M5 12.5l4.2 4.2L19 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-semibold">{title}</span>
        {description ? <span className="truncate text-caption text-muted-foreground">{description}</span> : null}
      </span>
      {action ? (
        <button
          type="button"
          onClick={() => {
            action.onClick();
            onDismiss();
          }}
          className="flex min-h-11 shrink-0 cursor-pointer items-center rounded-pill px-3 font-display text-body font-bold text-link hover:bg-muted focus-visible:shadow-focus focus-visible:outline-none"
        >
          {action.label}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="flex size-11 shrink-0 items-center justify-center rounded-pill text-muted-foreground hover:bg-muted focus-visible:shadow-focus focus-visible:outline-none"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
  // On <body>, so it stays announced and clickable when an open dialog has
  // hidden the rest of the page from assistive tech.
  return typeof document === "undefined" ? toast : createPortal(toast, document.body);
}
