"use client";

import * as React from "react";
import { DropdownMenu } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * Overflow ("⋯") menu: keyboard navigation, typeahead, Esc and outside-click
 * to close, and focus return come from Radix. Items are 44px tall.
 *
 *   <Menu label="More for Jane">
 *     <MenuItem onSelect={edit}>Edit details</MenuItem>
 *     <MenuItem tone="destructive" onSelect={remove}>Delete</MenuItem>
 *   </Menu>
 */
export function Menu({
  label,
  children,
  trigger,
  align = "end",
}: {
  /** Accessible name of the trigger, e.g. "More for Jane Wanjiku". */
  label: string;
  children: React.ReactNode;
  /** Custom trigger content; defaults to a ⋯ icon button. */
  trigger?: React.ReactNode;
  align?: "start" | "end";
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={label}
        className={cn(
          "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-pill text-muted-foreground",
          "outline-none hover:bg-muted hover:text-foreground focus-visible:shadow-focus data-[state=open]:bg-muted",
        )}
      >
        {trigger ?? (
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          data-slot="menu"
          align={align}
          sideOffset={4}
          // Above dialogs and drawers, which sit at z-50.
          className="z-120 min-w-48 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-float outline-none"
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MenuItem({
  children,
  onSelect,
  tone = "default",
  disabled,
}: {
  children: React.ReactNode;
  onSelect: () => void;
  /** "destructive" for Block, Delete, Remove. They still confirm in a Dialog. */
  tone?: "default" | "destructive";
  disabled?: boolean;
}) {
  return (
    <DropdownMenu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        "flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-body-lg font-semibold outline-none select-none",
        "data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60",
        tone === "destructive" ? "text-destructive-text" : "text-foreground",
      )}
    >
      {children}
    </DropdownMenu.Item>
  );
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-border" />;
}
