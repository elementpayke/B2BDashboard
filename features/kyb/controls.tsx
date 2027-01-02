"use client";
import * as React from "react";
import ChoicePicker from "@/components/ui/ChoicePicker";
import { Field } from "@/components/ui/Field";
import { ISO_COUNTRIES } from "@/lib/data/isoCountries";
import { cn } from "@/lib/utils";

const COUNTRY_OPTIONS = ISO_COUNTRIES.map((c) => ({ value: c.code, label: c.name }));

/** Legend + hint/error for a group of controls (fieldset), styled like a form Field label. */
function GroupFrame({
  legend,
  hint,
  error,
  optional,
  id,
  children,
}: {
  legend: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  id: string;
  children: (describedBy: string | undefined) => React.ReactNode;
}) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  return (
    <fieldset data-slot="kyb-group" className="flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-lead font-semibold leading-snug text-foreground">
        {legend}
        {optional ? <span className="font-normal text-muted-foreground"> (optional)</span> : null}
      </legend>
      {hint && !error ? (
        <p id={hintId} className="-mt-1 text-body leading-snug text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {children(describedBy)}
      {error ? (
        <p id={errorId} role="alert" className="text-body font-semibold text-destructive-text">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * Small single-choice set (2–6 options) as tappable chips instead of a
 * dropdown: every option is visible and one tap picks it. Native radios
 * underneath, so arrow keys and screen readers work as expected.
 */
export function OptionChips<T extends string>({
  name,
  legend,
  hint,
  error,
  value,
  options,
  onChange,
  columns,
  optional,
}: {
  name: string;
  legend: React.ReactNode;
  optional?: boolean;
  hint?: React.ReactNode;
  error?: string;
  value: T | "";
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Grid columns on mobile; omit to wrap chips by content. */
  columns?: 2 | 3 | 4;
}) {
  const id = React.useId();
  return (
    <GroupFrame legend={legend} hint={hint} error={error} id={id} optional={optional}>
      {(describedBy) => (
        <div
          role="radiogroup"
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={cn(
            columns === 2 && "grid grid-cols-2 gap-2 desktop:grid-cols-3",
            columns === 3 && "grid grid-cols-3 gap-2",
            columns === 4 && "grid grid-cols-4 gap-2",
            !columns && "flex flex-wrap gap-2",
          )}
        >
          {options.map((o) => (
            <label
              key={o.value}
              className={cn(
                "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-input bg-input-background px-4 text-center",
                "text-body-lg font-semibold text-foreground select-none",
                "transition-[border-color,background-color,box-shadow] duration-150 ease-standard hover:border-ring",
                "has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground",
                "has-focus-visible:shadow-focus",
                error && "border-destructive",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={value === o.value}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              {o.label}
            </label>
          ))}
        </div>
      )}
    </GroupFrame>
  );
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function splitIso(value: string): { d: string; m: string; y: string } {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!iso) return { d: "", m: "", y: "" };
  return { d: String(Number(iso[3])), m: String(Number(iso[2])), y: iso[1] };
}

const partClass = cn(
  "h-12 w-full rounded-md border border-input bg-input-background px-3.5",
  "text-title desktop:text-lead text-foreground placeholder:text-placeholder",
  "outline-none transition-[border-color,box-shadow] duration-150 ease-standard",
  "focus-visible:border-ring focus-visible:shadow-focus aria-invalid:border-destructive",
);

/**
 * Day / month / year in three boxes (GOV.UK "memorable date" pattern).
 * Avoids the browser date picker's mm/dd vs dd/mm ambiguity and the long
 * scroll back to a birth year. Emits `YYYY-MM-DD`, or "" while incomplete.
 */
export function DateField({
  legend,
  hint,
  error,
  value,
  onChange,
  autoCompletePrefix,
}: {
  legend: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  value: string;
  onChange: (iso: string) => void;
  /** "bday" turns on browser autofill for a date of birth. */
  autoCompletePrefix?: "bday";
}) {
  const id = React.useId();
  const [parts, setParts] = React.useState(() => splitIso(value));
  const lastEmitted = React.useRef(value);

  // Pick up values that arrive from outside (resume from a saved profile).
  React.useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setParts(splitIso(value));
    }
  }, [value]);

  const update = (patch: Partial<typeof parts>) => {
    const next = { ...parts, ...patch };
    setParts(next);
    const complete = next.d && next.m && next.y.length === 4;
    const iso = complete ? `${next.y}-${next.m.padStart(2, "0")}-${next.d.padStart(2, "0")}` : "";
    // An incomplete date still counts as "typed" so validation can say "Enter a real date".
    const emitted = complete ? iso : next.d || next.m || next.y ? `${next.y}-${next.m}-${next.d}` : "";
    lastEmitted.current = emitted;
    onChange(emitted);
  };

  return (
    <GroupFrame legend={legend} hint={hint} error={error} id={id}>
      {(describedBy) => (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.4fr)] gap-2">
          <label className="flex flex-col gap-1 text-body text-muted-foreground">
            Day
            <input
              inputMode="numeric"
              autoComplete={autoCompletePrefix ? "bday-day" : "off"}
              maxLength={2}
              value={parts.d}
              onChange={(e) => update({ d: e.target.value.replace(/\D/g, "").slice(0, 2) })}
              aria-describedby={describedBy}
              aria-invalid={error ? true : undefined}
              className={partClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-body text-muted-foreground">
            Month
            <select
              value={parts.m}
              autoComplete={autoCompletePrefix ? "bday-month" : "off"}
              onChange={(e) => update({ m: e.target.value })}
              aria-describedby={describedBy}
              aria-invalid={error ? true : undefined}
              className={cn(partClass, "cursor-pointer pr-2")}
            >
              <option value="">Month</option>
              {MONTHS.map((name, i) => (
                <option key={name} value={String(i + 1)}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-body text-muted-foreground">
            Year
            <input
              inputMode="numeric"
              autoComplete={autoCompletePrefix ? "bday-year" : "off"}
              maxLength={4}
              placeholder="YYYY"
              value={parts.y}
              onChange={(e) => update({ y: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              aria-describedby={describedBy}
              aria-invalid={error ? true : undefined}
              className={partClass}
            />
          </label>
        </div>
      )}
    </GroupFrame>
  );
}

/**
 * Single choice from a short list as a dropdown: popover on desktop, bottom
 * sheet on mobile (same picker as country, so every select in the flow looks alike).
 */
export function SelectField<T extends string>({
  label,
  hint,
  error,
  value,
  options,
  onChange,
  placeholder = "Choose one",
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  value: T | "";
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error} labelStyle="form">
      {(a) => (
        <div aria-describedby={a["aria-describedby"]} className={cn(error && "[&_button]:border-destructive")}>
          <ChoicePicker
            id={a.id}
            label={label}
            hideLabel
            title={label}
            placeholder={placeholder}
            value={value}
            options={options}
            searchable={false}
            compactSheet
            onChange={(v) => onChange(v as T)}
          />
        </div>
      )}
    </Field>
  );
}

/** Searchable country picker (popover on desktop, bottom sheet on mobile) inside a form Field. */
export function CountryField({
  label,
  hint,
  error,
  value,
  onChange,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <Field label={label} hint={hint} error={error} labelStyle="form">
      {(a) => (
        <div aria-describedby={a["aria-describedby"]} className={cn(error && "[&_button]:border-destructive")}>
          <ChoicePicker
            id={a.id}
            label={label}
            hideLabel
            title={label}
            placeholder="Search countries"
            value={value}
            options={COUNTRY_OPTIONS}
            searchable
            onChange={onChange}
          />
        </div>
      )}
    </Field>
  );
}

/** A titled group of fields inside a step. */
export function FormSection({
  title,
  description,
  children,
}: {
  title?: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5">
      {title ? (
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-title font-bold tracking-title text-foreground">{title}</h2>
          {description ? <p className="text-body-lg leading-body text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
