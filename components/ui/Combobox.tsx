"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { cn } from "@/lib/utils";

export type ComboboxOption = {
  value: string;
  label: string;
  /** Decorative mark before the label (flag, coin). Mark it aria-hidden. */
  leading?: React.ReactNode;
  /** Short right-aligned text, e.g. a currency code. Also shown on the trigger. */
  trailing?: string;
  /** Extra text the search box matches (currency code, alias…). */
  keywords?: string;
};

export type ComboboxProps = {
  value: string;
  options: ComboboxOption[];
  onChange: (value: string) => void;
  /** Trigger text while nothing is chosen. */
  placeholder?: string;
  /** Show a search box. Defaults to on for more than 8 options. */
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  /** Injected by `<Field>`. */
  id?: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

/**
 * Single-choice dropdown with an optional search box, for lists that are too
 * long for option cards (countries, currencies). Works inside `<Dialog>`:
 * Radix layers the popover above it and hands focus over. Wrap in `<Field>`
 * for the label.
 *
 *   <Field label="Country of the bank account">
 *     <Combobox value={country} onChange={setCountry} options={countries} placeholder="Choose a country" />
 *   </Field>
 */
export function Combobox({
  value,
  options,
  onChange,
  placeholder = "Choose…",
  searchable,
  searchPlaceholder = "Search",
  disabled,
  className,
  id,
  ...aria
}: ComboboxProps) {
  const autoId = React.useId();
  const triggerId = id ?? `combobox-${autoId}`;
  const listId = `${triggerId}-list`;
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [highlight, setHighlight] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.value === value) ?? null;
  const showSearch = searchable ?? options.length > 8;
  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.trailing ?? ""} ${o.keywords ?? ""}`.toLowerCase().includes(q));
  }, [options, query]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    setQuery("");
    if (next) setHighlight(Math.max(0, options.findIndex((o) => o.value === value)));
  };

  const pick = (next: string) => {
    onChange(next);
    onOpenChange(false);
  };

  // Keep the highlighted option in view while arrowing through a long list.
  React.useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${highlight}"]`);
    el?.scrollIntoView?.({ block: "nearest" });
  }, [highlight, open]);

  const onListKeyDown = (event: React.KeyboardEvent) => {
    const last = Math.max(0, filtered.length - 1);
    const moves: Record<string, () => number> = {
      ArrowDown: () => Math.min(highlight + 1, last),
      ArrowUp: () => Math.max(highlight - 1, 0),
      Home: () => 0,
      End: () => last,
    };
    if (moves[event.key]) {
      event.preventDefault();
      setHighlight(moves[event.key]());
    } else if (event.key === "Enter") {
      event.preventDefault();
      const choice = filtered[highlight];
      if (choice) pick(choice.value);
    }
  };

  const activeId = filtered[highlight] ? `${listId}-${highlight}` : undefined;

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        data-slot="combobox"
        className={cn(
          "flex h-12 w-full cursor-pointer items-center gap-2.5 rounded-md border border-input bg-input-background px-3 text-left",
          "text-title desktop:text-lead text-foreground",
          "outline-none transition-[border-color,box-shadow] duration-150 ease-standard",
          "focus-visible:border-ring focus-visible:shadow-focus data-[state=open]:border-ring",
          "aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-60",
          className,
        )}
        {...aria}
      >
        {selected ? (
          <>
            {selected.leading}
            <span className="min-w-0 flex-1 truncate font-semibold">{selected.label}</span>
            {selected.trailing ? <span className="text-body text-muted-foreground">{selected.trailing}</span> : null}
          </>
        ) : (
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{placeholder}</span>
        )}
        <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          data-slot="combobox-content"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (showSearch ? searchRef.current : listRef.current)?.focus();
          }}
          // Above dialogs and drawers, which sit at z-50.
          className={cn(
            "z-120 flex w-(--radix-popover-trigger-width) min-w-56 flex-col overflow-hidden rounded-xl border border-border",
            "max-h-(--radix-popover-content-available-height) bg-popover text-popover-foreground shadow-float outline-none",
          )}
        >
          {showSearch ? (
            <div className="border-b border-border p-1.5">
              <input
                ref={searchRef}
                type="text"
                role="searchbox"
                aria-label={searchPlaceholder}
                aria-controls={listId}
                aria-activedescendant={activeId}
                placeholder={searchPlaceholder}
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlight(0);
                }}
                onKeyDown={onListKeyDown}
                className={cn(
                  "h-11 w-full rounded-md border border-input bg-input-background px-3 text-body-lg text-foreground",
                  "outline-none placeholder:text-placeholder focus-visible:border-ring",
                )}
              />
            </div>
          ) : null}
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={triggerId}
            aria-activedescendant={showSearch ? undefined : activeId}
            tabIndex={showSearch ? -1 : 0}
            onKeyDown={showSearch ? undefined : onListKeyDown}
            className="max-h-80 overflow-y-auto overscroll-contain p-1 outline-none"
          >
            {filtered.length === 0 ? (
              <p className="px-3 py-3 text-body text-muted-foreground">No matches</p>
            ) : (
              filtered.map((o, i) => (
                <div
                  key={o.value}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={o.value === value}
                  data-highlighted={i === highlight ? "" : undefined}
                  onPointerMove={() => setHighlight(i)}
                  onClick={() => pick(o.value)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-3 py-2 text-body-lg text-foreground",
                    "data-highlighted:bg-muted aria-selected:font-semibold",
                  )}
                >
                  {o.leading}
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.trailing ? <span className="text-body text-muted-foreground">{o.trailing}</span> : null}
                  <svg
                    viewBox="0 0 20 20"
                    className={cn("size-4 shrink-0 text-primary", o.value === value ? "visible" : "invisible")}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden
                  >
                    <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              ))
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
