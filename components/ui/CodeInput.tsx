"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type CodeCharset = "numeric" | "alphanumeric";

function sanitise(raw: string, length: number, charset: CodeCharset): string {
  const cleaned =
    charset === "numeric" ? raw.replace(/\D/g, "") : raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return cleaned.slice(0, length);
}

export type CodeInputProps = {
  value: string;
  onChange: (next: string) => void;
  /** Fired when the last box fills — lets the form submit itself. */
  onComplete?: (code: string) => void;
  length?: number;
  /** "alphanumeric" upper-cases letters (email codes); "numeric" keeps digits only (TOTP). */
  charset?: CodeCharset;
  /** Accessible name of the group, e.g. "Verification code". */
  label: string;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  "aria-describedby"?: string;
};

/**
 * Segmented one-time-code input: one box per character, typed or pasted.
 * Typing advances, Backspace on an empty box steps back, arrows/Home/End move,
 * a paste fills from the caret (spaces and dashes are ignored), and the first
 * box carries `one-time-code` so phone autofill works. The boxes are a single
 * labelled group with a live progress line, not six unlabelled fields.
 */
export function CodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  charset = "numeric",
  label,
  disabled = false,
  invalid = false,
  autoFocus = false,
  "aria-describedby": describedBy,
}: CodeInputProps) {
  const refs = React.useRef<Array<HTMLInputElement | null>>([]);
  const chars = React.useMemo(() => {
    const clean = sanitise(value, length, charset);
    return Array.from({ length }, (_, i) => clean[i] ?? "");
  }, [value, length, charset]);
  const filled = chars.filter(Boolean).length;
  const unit = charset === "numeric" ? "digits" : "characters";

  React.useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  function focusBox(index: number) {
    refs.current[Math.max(0, Math.min(length - 1, index))]?.focus();
  }

  function commit(next: string[], focusIndex: number) {
    const clean = sanitise(next.join(""), length, charset);
    onChange(clean);
    focusBox(focusIndex);
    if (clean.length === length) onComplete?.(clean);
  }

  function spread(index: number, raw: string) {
    const typed = sanitise(raw, length, charset);
    if (!typed) return;
    const next = chars.slice();
    typed.split("").forEach((c, offset) => {
      if (index + offset < length) next[index + offset] = c;
    });
    commit(next, index + typed.length);
  }

  function onKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: length - 1,
    };
    if (e.key === "Backspace") {
      e.preventDefault();
      const next = chars.slice();
      if (next[index]) {
        next[index] = "";
        commit(next, index);
      } else if (index > 0) {
        next[index - 1] = "";
        commit(next, index - 1);
      }
    } else if (e.key in moves) {
      e.preventDefault();
      focusBox(moves[e.key]);
    }
  }

  return (
    <div
      data-slot="code-input"
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
      className="relative flex gap-2"
    >
      {chars.map((char, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          // Only one real one-time-code field: some password managers fill
          // just the first box when every box claims the token.
          autoComplete={i === 0 ? "one-time-code" : "off"}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          inputMode={charset === "numeric" ? "numeric" : "text"}
          maxLength={length}
          value={char}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-label={`Character ${i + 1} of ${length}`}
          onChange={(e) => spread(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={(e) => {
            e.preventDefault();
            spread(i, e.clipboardData.getData("text"));
          }}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-14 w-full min-w-0 rounded-md border bg-input-background text-center font-mono text-headline font-medium uppercase text-foreground",
            "outline-none transition-[border-color,box-shadow] duration-150 ease-standard",
            "focus-visible:border-ring focus-visible:shadow-focus disabled:opacity-60",
            char ? "border-primary" : "border-input",
            "aria-invalid:border-destructive aria-invalid:bg-destructive-tint",
          )}
        />
      ))}
      <span aria-live="polite" className="sr-only">
        {filled === length ? "Code complete" : `${filled} of ${length} ${unit} entered`}
      </span>
    </div>
  );
}
