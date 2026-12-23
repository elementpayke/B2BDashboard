import { activityInstantMs } from "@/lib/services/transactionPresentation";
import type { ActivityItem } from "./ActivityList";

export type ActivitySortKey = "payment" | "type" | "amount" | "status" | "date";
export type ActivitySortDirection = "asc" | "desc";
export type ActivitySort = { key: ActivitySortKey; direction: ActivitySortDirection };

export const DEFAULT_ACTIVITY_SORT: ActivitySort = { key: "date", direction: "desc" };

/** Raw fields presented rows carry alongside the display strings. */
export type SortableActivityItem = ActivityItem & {
  created_at?: string | null;
  amount_fiat?: string | number | null;
  direction?: string | null;
};

const NUMERIC_KEYS: ReadonlySet<ActivitySortKey> = new Set(["amount", "date"]);

/**
 * Header click: the active column flips direction; a new column starts
 * largest/newest-first for numbers and dates, A→Z for text.
 */
export function nextActivitySort(current: ActivitySort, key: ActivitySortKey): ActivitySort {
  if (current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key, direction: NUMERIC_KEYS.has(key) ? "desc" : "asc" };
}

/** Signed amount: outgoing rows are negative. Falls back to the display string. */
export function activityAmountValue(item: SortableActivityItem): number | null {
  const raw = item.amount_fiat;
  const n = typeof raw === "number" ? raw : Number(String(raw ?? "").replace(/,/g, "").trim());
  if (raw != null && String(raw).trim() !== "" && Number.isFinite(n)) {
    return item.direction === "out" ? -Math.abs(n) : n;
  }
  const match = String(item.amount ?? "")
    .replace(/\u2212/g, "-")
    .replace(/,/g, "")
    .match(/[-+]?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function activityDateValue(item: SortableActivityItem): number | null {
  const ms = activityInstantMs(item.created_at);
  return ms > 0 ? ms : null;
}

function activityTextValue(item: SortableActivityItem, key: ActivitySortKey): string {
  if (key === "payment") return item.client ?? "";
  if (key === "type") return item.type ?? "";
  return item.statusLabel ?? "";
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/**
 * Sorts loaded rows in place of server ordering — the orders API has no sort
 * params, so this only orders the current page (or latest-50 matches).
 * The default sort returns rows untouched: callers already merge newest-first.
 * Rows missing a number/date sink to the end in either direction.
 */
export function sortActivityItems<T extends SortableActivityItem>(
  items: T[],
  sort: ActivitySort,
): T[] {
  if (sort.key === DEFAULT_ACTIVITY_SORT.key && sort.direction === DEFAULT_ACTIVITY_SORT.direction) {
    return items;
  }
  const factor = sort.direction === "asc" ? 1 : -1;
  if (NUMERIC_KEYS.has(sort.key)) {
    const value = sort.key === "amount" ? activityAmountValue : activityDateValue;
    return [...items].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
      return (va - vb) * factor;
    });
  }
  return [...items].sort(
    (a, b) => collator.compare(activityTextValue(a, sort.key), activityTextValue(b, sort.key)) * factor,
  );
}
