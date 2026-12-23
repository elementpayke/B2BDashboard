import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACTIVITY_SORT,
  activityAmountValue,
  nextActivitySort,
  sortActivityItems,
  type SortableActivityItem,
} from "./activitySort";

function row(overrides: Partial<SortableActivityItem> & { id: string }): SortableActivityItem {
  return {
    client: "Client",
    type: "Deposit",
    amount: "+0.00 KES",
    statusLabel: "Completed",
    statusColor: "var(--positive)",
    statusSoft: "var(--positive-tint)",
    ...overrides,
  };
}

const rows: SortableActivityItem[] = [
  row({
    id: "a",
    client: "beta Ltd",
    type: "Payout",
    amount: "−1,200.00 KES",
    amount_fiat: "1200",
    direction: "out",
    statusLabel: "Pending",
    created_at: "2026-12-20T10:00:00Z",
  }),
  row({
    id: "b",
    client: "Alpha Inc",
    type: "deposit",
    amount: "+9.50 USDC",
    amount_fiat: "9.5",
    direction: "in",
    statusLabel: "Failed",
    created_at: "2026-12-23T10:00:00Z",
  }),
  row({
    id: "c",
    client: "Gamma",
    type: "Stellar send",
    amount: "+150.00 KES",
    amount_fiat: "150",
    direction: "in",
    statusLabel: "Completed",
    created_at: "2026-12-21T10:00:00Z",
  }),
];

const ids = (items: SortableActivityItem[]) => items.map((item) => item.id);

describe("nextActivitySort", () => {
  it("flips direction on the active column", () => {
    expect(nextActivitySort(DEFAULT_ACTIVITY_SORT, "date")).toEqual({ key: "date", direction: "asc" });
    expect(nextActivitySort({ key: "payment", direction: "asc" }, "payment")).toEqual({
      key: "payment",
      direction: "desc",
    });
  });

  it("starts numeric columns descending and text columns ascending", () => {
    expect(nextActivitySort(DEFAULT_ACTIVITY_SORT, "amount").direction).toBe("desc");
    expect(nextActivitySort(DEFAULT_ACTIVITY_SORT, "payment").direction).toBe("asc");
    expect(nextActivitySort(DEFAULT_ACTIVITY_SORT, "type").direction).toBe("asc");
    expect(nextActivitySort(DEFAULT_ACTIVITY_SORT, "status").direction).toBe("asc");
    expect(nextActivitySort({ key: "payment", direction: "asc" }, "date").direction).toBe("desc");
  });
});

describe("activityAmountValue", () => {
  it("signs outgoing amounts negative", () => {
    expect(activityAmountValue(rows[0])).toBe(-1200);
    expect(activityAmountValue(rows[1])).toBe(9.5);
  });

  it("falls back to the display string, including the unicode minus", () => {
    expect(activityAmountValue(row({ id: "x", amount: "−1,234.50 KES" }))).toBe(-1234.5);
    expect(activityAmountValue(row({ id: "y", amount: "+1.89 USDC" }))).toBe(1.89);
    expect(activityAmountValue(row({ id: "z", amount: "—" }))).toBeNull();
  });
});

describe("sortActivityItems", () => {
  it("leaves the default (date, newest first) order to the caller", () => {
    expect(sortActivityItems(rows, DEFAULT_ACTIVITY_SORT)).toBe(rows);
  });

  it("sorts dates chronologically", () => {
    expect(ids(sortActivityItems(rows, { key: "date", direction: "asc" }))).toEqual(["a", "c", "b"]);
  });

  it("sorts amounts numerically by signed value, not as strings", () => {
    expect(ids(sortActivityItems(rows, { key: "amount", direction: "desc" }))).toEqual(["c", "b", "a"]);
    expect(ids(sortActivityItems(rows, { key: "amount", direction: "asc" }))).toEqual(["a", "b", "c"]);
  });

  it("sorts text columns case-insensitively", () => {
    expect(ids(sortActivityItems(rows, { key: "payment", direction: "asc" }))).toEqual(["b", "a", "c"]);
    expect(ids(sortActivityItems(rows, { key: "payment", direction: "desc" }))).toEqual(["c", "a", "b"]);
    expect(ids(sortActivityItems(rows, { key: "type", direction: "asc" }))).toEqual(["b", "a", "c"]);
    expect(ids(sortActivityItems(rows, { key: "status", direction: "asc" }))).toEqual(["c", "b", "a"]);
  });

  it("keeps rows without a date or amount last in either direction", () => {
    const undated = [...rows, row({ id: "n", amount: "—", created_at: null })];
    for (const direction of ["asc", "desc"] as const) {
      expect(ids(sortActivityItems(undated, { key: "date", direction })).at(-1)).toBe("n");
      expect(ids(sortActivityItems(undated, { key: "amount", direction })).at(-1)).toBe("n");
    }
  });

  it("does not mutate its input", () => {
    const before = ids(rows);
    sortActivityItems(rows, { key: "amount", direction: "asc" });
    expect(ids(rows)).toEqual(before);
  });
});
