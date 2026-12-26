import { describe, expect, it } from "vitest";
import { providerDisplayName, providerDisplayNames } from "./providerNames";

describe("providerDisplayName", () => {
  it("uses the usual operator name for raw partner labels", () => {
    expect(providerDisplayName("MTN_Rwanda")).toBe("MTN");
    expect(providerDisplayName("Mtn Mobile Money BJ")).toBe("MTN");
    expect(providerDisplayName("M PESA")).toBe("M-Pesa");
    expect(providerDisplayName("TIGO")).toBe("Tigo");
  });

  it("only tidies names it doesn't recognise", () => {
    expect(providerDisplayName("Equity_Bank  Kenya")).toBe("Equity Bank Kenya");
  });

  it("merges labels that collapse to the same operator", () => {
    expect(providerDisplayNames(["MTN", "Moov", "Mtn Mobile Money BJ"])).toEqual(["MTN", "Moov"]);
  });
});
