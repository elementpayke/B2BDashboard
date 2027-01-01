/**
 * Browser copy of the backend's KYB "junk input" checks
 * (Mboka-Backend app/utils/kyb/field_quality.py on main). Running them here
 * catches the same mistakes before a save, with the same wording, so users
 * rarely see a server-side rejection. Each returns an error message, or null.
 * Keep in step with the backend file; kybFieldQuality.test.ts pins its cases.
 */

const NON_ALNUM = /[\W_]+/gu;
const JUNK_WORDS = new Set(["test", "tests", "testing", "demo", "asdf", "asdfgh", "qwerty", "dummy", "fake", "sample", "xxx"]);
const FILLER_WORDS = new Set([
  "ltd", "limited", "llc", "inc", "plc", "corp", "corporation", "co", "company", "gmbh",
  "business", "biz", "enterprise", "enterprises", "group", "the",
]);
const PLACEHOLDERS = new Set(["NA", "NONE", "NIL", "NULL", "TEST", "UNKNOWN", "TBD", "ASDF", "QWERTY"]);
const E164 = /^\+[1-9]\d{7,14}$/;

const isLetter = (ch: string) => /\p{L}/u.test(ch);

/** "pvt-ab/123 " → "PVTAB123"; "" when nothing is left. */
export function normalizeIdentifier(value: string): string {
  return value.replace(NON_ALNUM, "").toUpperCase();
}

export function businessNameProblem(value: string): string | null {
  const text = value.split(/\s+/).filter(Boolean).join(" ");
  if ([...text].filter(isLetter).length < 3) return "Enter the full registered business name.";
  const words = text
    .toLowerCase()
    .split(NON_ALNUM)
    .map((w) => w.replace(/\d+/g, ""))
    .filter(Boolean);
  const core = words.filter((w) => !FILLER_WORDS.has(w));
  if (core.length && core.every((w) => JUNK_WORDS.has(w))) return "Enter the real registered business name.";
  if (new Set([...text.toLowerCase()].filter(isLetter)).size === 1) return "Enter the real registered business name.";
  return null;
}

export function identifierProblem(value: string, label: string): string | null {
  const norm = normalizeIdentifier(value.trim());
  const bad = `Enter a real ${label}.`;
  if (!norm || PLACEHOLDERS.has(norm) || ["TEST", "ASDF"].includes(norm.replace(/\d+$/, ""))) return bad;
  if (norm.length >= 3 && new Set(norm).size === 1) return bad;
  // Whole-value runs only: "C123456" can be a real number, "123456" can't.
  if (norm.length >= 5 && /^\d+$/.test(norm) && ("01234567890123456789".includes(norm) || "98765432109876543210".includes(norm))) {
    return bad;
  }
  return null;
}

export function websiteProblem(value: string): string | null {
  const text = value.trim();
  const bad = "Enter a full website address, for example https://company.com";
  if (/\s/.test(text)) return bad;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return bad;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return bad;
  const host = url.hostname.replace(/^\.+|\.+$/g, "");
  if (!host.includes(".")) return bad;
  return null;
}

/** Spaces, dots, dashes and brackets are formatting; the backend strips them too. */
export function cleanPhone(value: string): string {
  return value.trim().replace(/[\s().-]+/g, "");
}

export function phoneProblem(value: string): string | null {
  return E164.test(cleanPhone(value)) ? null : "Use international format with the country code, for example +254712345678.";
}
