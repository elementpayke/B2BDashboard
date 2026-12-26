/**
 * Helpers for background merchant-order watches that outlive send/deposit modals.
 *
 * Security: only positive 32-bit ints are accepted (never raw path/query strings
 * with letters). Reliability: newest-wins cap so a stuck poll set cannot grow
 * without bound if the user fires many corridors in one session.
 */

export const MAX_WATCHED_ORDERS = 5;

/** Accept only a positive 32-bit merchant order id from API/session state. */
export function sanitizeMerchantOrderId(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw <= 0 || raw >= 2 ** 31) return null;
    return raw;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^\d{1,10}$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n <= 0 || n >= 2 ** 31) return null;
    return n;
  }
  return null;
}

/** Append a sanitized id; de-dupe; keep the newest `max` entries. */
export function addWatchedOrderId(
  ids: readonly number[],
  next: unknown,
  max: number = MAX_WATCHED_ORDERS,
): number[] {
  const id = sanitizeMerchantOrderId(next);
  if (id == null) return ids.slice();
  const without = ids.filter((x) => x !== id);
  return [...without, id].slice(-Math.max(1, max));
}

/** Drop a terminal (or abandoned) id from the watch set. */
export function removeWatchedOrderId(
  ids: readonly number[],
  raw: unknown,
): number[] {
  const id = sanitizeMerchantOrderId(raw);
  if (id == null) return ids.slice();
  return ids.filter((x) => x !== id);
}
