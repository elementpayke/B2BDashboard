import { describe, expect, it } from "vitest";
import { buildFundingSources, defaultSource } from "./sources";

const stable = (over: Record<string, unknown>) => ({
  id: "17",
  entityId: "pcus_1",
  assetType: "stablecoin",
  currency: "USDC",
  network: "Stellar",
  status: "active",
  balance: { available: "25000.00" },
  ...over,
});

describe("buildFundingSources", () => {
  it("lists ready stablecoin and fiat accounts with Stellar USDC first", () => {
    const sources = buildFundingSources(
      [stable({ id: "a", currency: "USDT", network: "Base", balance: { available: "3400" } }), stable({}), stable({ id: "x", status: "closed" })],
      [{ id: "f1", entity_id: "pcus_1", currency: "KES", status: "active", balance: { available: "1250000" } }, { id: "f2", entity_id: "pcus_1", currency: "USD", status: "pending" }],
    );
    expect(sources.map((s) => s.accountId)).toEqual(["17", "a", "f1"]);
    expect(sources[0]).toMatchObject({ kind: "stablecoin", label: "USDC · Stellar", available: "25000.00", isDefault: true });
    expect(sources[2]).toMatchObject({ kind: "fiat", label: "KES account", currency: "KES" });
  });

  it("skips accounts without ids", () => {
    expect(buildFundingSources([stable({ id: "" })], [{ currency: "KES", status: "active" }])).toEqual([]);
  });
});

describe("defaultSource", () => {
  it("prefers USDC on Stellar, else the first source", () => {
    const sources = buildFundingSources([stable({ id: "a", currency: "USDT", network: "Base" }), stable({})], []);
    expect(defaultSource(sources)?.accountId).toBe("17");
    expect(defaultSource(sources.slice(1))?.accountId).toBe("a");
    expect(defaultSource([])).toBeNull();
  });
});
