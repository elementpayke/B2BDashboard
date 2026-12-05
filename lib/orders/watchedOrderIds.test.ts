import { describe, expect, it } from "vitest";
import {
  MAX_WATCHED_ORDERS,
  addWatchedOrderId,
  removeWatchedOrderId,
  sanitizeMerchantOrderId,
} from "./watchedOrderIds";

describe("sanitizeMerchantOrderId", () => {
  it("accepts positive integers only", () => {
    expect(sanitizeMerchantOrderId(113)).toBe(113);
    expect(sanitizeMerchantOrderId("114")).toBe(114);
  });

  it("rejects spoofed / unsafe ids (security)", () => {
    expect(sanitizeMerchantOrderId(0)).toBeNull();
    expect(sanitizeMerchantOrderId(-1)).toBeNull();
    expect(sanitizeMerchantOrderId(1.5)).toBeNull();
    expect(sanitizeMerchantOrderId("EP-BANK-abc")).toBeNull();
    expect(sanitizeMerchantOrderId("113;drop")).toBeNull();
    expect(sanitizeMerchantOrderId("../../etc/passwd")).toBeNull();
    expect(sanitizeMerchantOrderId("0xdead")).toBeNull();
    expect(sanitizeMerchantOrderId(null)).toBeNull();
    expect(sanitizeMerchantOrderId(undefined)).toBeNull();
    expect(sanitizeMerchantOrderId({})).toBeNull();
    expect(sanitizeMerchantOrderId(2 ** 31)).toBeNull();
  });
});

describe("addWatchedOrderId / removeWatchedOrderId", () => {
  it("de-dupes and keeps newest within the cap (reliability)", () => {
    let ids: number[] = [];
    for (let i = 1; i <= MAX_WATCHED_ORDERS + 3; i += 1) {
      ids = addWatchedOrderId(ids, i);
    }
    expect(ids).toHaveLength(MAX_WATCHED_ORDERS);
    expect(ids[0]).toBe(4);
    expect(ids[ids.length - 1]).toBe(MAX_WATCHED_ORDERS + 3);
  });

  it("ignores invalid appends without mutating trust boundaries", () => {
    const ids = addWatchedOrderId([10], "not-an-id");
    expect(ids).toEqual([10]);
  });

  it("removes a terminal id so polling can stop", () => {
    expect(removeWatchedOrderId([10, 11, 12], 11)).toEqual([10, 12]);
    expect(removeWatchedOrderId([10], "nope")).toEqual([10]);
  });
});
