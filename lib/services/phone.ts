import { toE164 } from "@/lib/services/orders";

/**
 * Mobile number length (national significant digits, no trunk 0) per
 * calling code, for the mobile-money corridors we pay out to / collect from.
 *
 * Mboka only checks `+<dial><8–15 digits>` (app/services/orders/phone.py),
 * so a number one digit short passes the backend and fails at the provider
 * at quote time. Checking the length here lets the form flag it on entry.
 * Codes not listed fall back to the generic E.164 bounds.
 */
const MOBILE_NSN_LENGTH: Record<string, number> = {
  "20": 10, // EG
  "221": 9, // SN
  "225": 10, // CI
  "228": 8, // TG
  "229": 10, // BJ
  "233": 9, // GH
  "234": 10, // NG
  "237": 9, // CM
  "242": 9, // CG
  "243": 9, // CD
  "250": 9, // RW
  "254": 9, // KE
  "255": 9, // TZ
  "256": 9, // UG
  "260": 9, // ZM
  "265": 9, // MW
  "267": 8, // BW
  "27": 9, // ZA
};

const MOBILE_EXAMPLES: Record<string, string> = {
  "221": "+221771234567",
  "225": "+2250712345678",
  "228": "+22890123456",
  "229": "+2290197123456",
  "234": "+2348012345678",
  "237": "+237671234567",
  "242": "+242066123456",
  "27": "+27821234567",
};

/** Example mobile number in E.164 for a calling code — matches Mboka's own examples where it has them. */
export function exampleMobileNumber(dialCode: string): string {
  const known = MOBILE_EXAMPLES[dialCode];
  if (known) return known;
  const len = MOBILE_NSN_LENGTH[dialCode] ?? 9;
  return `+${dialCode}7${"12345678".slice(0, len - 1).padEnd(len - 1, "0")}`;
}

/** The national part of a number for display after a fixed `+<dial>` prefix. */
export function nationalPart(raw: string, dialCode: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    return digits.startsWith(dialCode) ? digits.slice(dialCode.length) : digits;
  }
  if (digits.startsWith("00" + dialCode)) return digits.slice(2 + dialCode.length);
  // Only strip a bare dial code when what's left is a full national number,
  // so a local number that happens to start with the same digits is kept.
  const len = MOBILE_NSN_LENGTH[dialCode];
  if (digits.startsWith(dialCode) && len && digits.length === dialCode.length + len) {
    return digits.slice(dialCode.length);
  }
  return digits;
}

/**
 * Validate a mobile-money number for a corridor as the user types.
 * Returns a user-facing error, or null when the number is fine (or empty —
 * "required" is the form's job, not this check's).
 */
export function mobileNumberError(raw: string, dialCode?: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || !dialCode) return null;
  if (/[^\d\s+()-]/.test(trimmed)) return "Use digits only.";

  const e164 = toE164(trimmed, dialCode);
  const digits = e164.slice(1);
  const example = exampleMobileNumber(dialCode);
  if (!digits.startsWith(dialCode)) {
    return `This number isn’t a +${dialCode} number. Enter it like ${example}.`;
  }
  const national = digits.slice(dialCode.length);
  const len = MOBILE_NSN_LENGTH[dialCode];
  if (len) {
    if (national.length < len) return `Too short — +${dialCode} numbers have ${len} digits after the code (e.g. ${example}).`;
    if (national.length > len) return `Too long — +${dialCode} numbers have ${len} digits after the code (e.g. ${example}).`;
  } else if (digits.length < 8 || digits.length > 15) {
    return `Check the number — enter it like ${example}.`;
  }
  return null;
}
