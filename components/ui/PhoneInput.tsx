import * as React from "react";
import { cn } from "@/lib/utils";
import { localDigits, toE164 } from "@/lib/services/orders";
import { nationalPart } from "@/lib/services/phone";

export type PhoneInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "onChange" | "type" | "prefix"
> & {
  /** Country calling code, digits only (e.g. "254"). Shown as a fixed `+254` prefix. */
  dialCode: string;
  /** Full number in E.164 (`+254712345678`), or "" when empty. Local formats are accepted too. */
  value: string;
  /** Called with the number in E.164, or "" when the field is cleared. */
  onValueChange: (e164: string) => void;
};

/**
 * Mobile number input with the corridor's country code collected for the
 * user: they type the local part only, a leading trunk 0 is dropped, and a
 * pasted `+254…` / `00254…` / `254…` number is folded into the prefix. Pair with
 * <Field>; validate with `mobileNumberError` from lib/services/phone.
 */
export function PhoneInput({
  dialCode,
  value,
  onValueChange,
  className,
  "aria-invalid": ariaInvalid,
  ...props
}: PhoneInputProps) {
  const national = nationalPart(value, dialCode);
  return (
    <div
      data-slot="phone-input"
      aria-invalid={ariaInvalid}
      className={cn(
        "flex h-12 w-full items-center overflow-hidden rounded-md border border-input bg-input-background",
        "transition-[border-color,box-shadow] duration-150 ease-standard",
        "focus-within:border-ring focus-within:shadow-focus",
        "aria-invalid:border-destructive",
        className,
      )}
    >
      <span
        className="flex h-full items-center border-r border-border px-3.5 font-mono text-title desktop:text-lead text-muted-foreground"
      >
        +{dialCode}
      </span>
      <input
        {...props}
        aria-invalid={ariaInvalid}
        type="tel"
        inputMode="tel"
        autoComplete={props.autoComplete ?? "tel-national"}
        value={national}
        onChange={(e) => {
          const raw = e.target.value;
          if (!raw.replace(/\D/g, "")) return onValueChange("");
          // Pasted / typed full numbers carry their own code; otherwise the
          // typed digits are the national part after the fixed prefix.
          // A full number typed without the plus ("256772123456") is the same number.
          const full = /^\s*(\+|00)/.test(raw)
            ? raw
            : `+${dialCode}${localDigits(nationalPart(raw.replace(/\D/g, ""), dialCode), dialCode)}`;
          onValueChange(toE164(full, dialCode));
        }}
        className="h-full min-w-0 flex-1 border-0 bg-transparent px-3.5 font-mono tabular-nums text-title desktop:text-lead text-foreground outline-none placeholder:text-placeholder disabled:cursor-not-allowed disabled:opacity-60"
      />
    </div>
  );
}
