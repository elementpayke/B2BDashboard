"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Compact grid input: 44px tall (touch target), red outline when invalid. */
export function CellInput({
  invalid,
  mono,
  className,
  ...props
}: React.ComponentProps<"input"> & { invalid?: boolean; mono?: boolean }) {
  return (
    <input
      data-slot="cell-input"
      aria-invalid={invalid || undefined}
      className={cn(
        "h-11 w-full min-w-0 rounded-md border border-input bg-input-background px-2.5 text-body text-foreground",
        "placeholder:text-placeholder outline-none transition-[border-color,box-shadow] duration-150 ease-standard",
        "focus-visible:border-ring focus-visible:shadow-focus aria-invalid:border-destructive",
        mono && "font-mono tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

export function CellSelect({
  invalid,
  className,
  children,
  ...props
}: React.ComponentProps<"select"> & { invalid?: boolean }) {
  return (
    <select
      data-slot="cell-select"
      aria-invalid={invalid || undefined}
      className={cn(
        "h-11 w-full min-w-0 cursor-pointer rounded-md border border-input bg-input-background px-2 text-body text-foreground",
        "outline-none focus-visible:border-ring focus-visible:shadow-focus aria-invalid:border-destructive",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

/** Filter pill with a count. `aria-pressed` carries the state. */
export function FilterChip({
  active,
  count,
  children,
  onClick,
}: {
  active: boolean;
  count?: number;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-pill border px-4 text-body font-semibold",
        "outline-none transition-colors duration-150 ease-standard focus-visible:shadow-focus",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-muted",
      )}
    >
      {children}
      {count !== undefined ? (
        <span className={cn("font-mono tabular-nums", active ? "text-primary-foreground" : "text-muted-foreground")}>
          {count}
        </span>
      ) : null}
    </button>
  );
}

/** Label + value row for side panels. */
export function PanelRow({
  label,
  children,
  strong,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className={cn("text-body", strong ? "font-bold text-foreground" : "text-muted-foreground")}>{label}</dt>
      <dd className={cn("text-right", strong && "font-bold")}>{children}</dd>
    </div>
  );
}

/** Thin progress bar for a run. Width comes from data, so it is the one dynamic style. */
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-2 w-full overflow-hidden rounded-pill bg-muted"
    >
      <div className="h-full rounded-pill bg-primary transition-[width] duration-250 ease-standard" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function downloadTextFile(text: string, filename: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
