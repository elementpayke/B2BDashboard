/**
 * Keeps what a customer types into a money field to a plain positive amount:
 * digits, thousands commas and one decimal point. Anything else (a minus
 * sign, letters, a second point) is dropped, and `rejected` says so, so the
 * field can explain instead of silently ignoring the key (issue M-10).
 */
export function sanitizeAmountInput(raw: string): { value: string; rejected: boolean } {
  let value = "";
  let seenPoint = false;
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      value += ch;
    } else if (ch === ",") {
      value += ch;
    } else if (ch === "." && !seenPoint) {
      seenPoint = true;
      value += ch;
    }
  }
  return { value, rejected: value !== raw };
}

/** The amount as a number, or null when it isn't one yet ("" or "."). */
export function amountInputValue(value: string): number | null {
  const cleaned = value.trim().replace(/,/g, "");
  if (!cleaned || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
