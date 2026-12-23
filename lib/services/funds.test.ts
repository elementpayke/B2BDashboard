import { describe, expect, it } from "vitest";
import {
  africaFundStage,
  estimateFiatFromStable,
  isAfricaFundProcessing,
  isAfricaFundTerminal,
} from "./funds";

describe("africa fund status helpers", () => {
  it("treats mid-pipeline statuses as processing", () => {
    expect(isAfricaFundProcessing("awaiting_stable")).toBe(true);
    expect(isAfricaFundProcessing("converting")).toBe(true);
    expect(isAfricaFundProcessing("completed")).toBe(false);
  });

  it("treats completed/failed/partial as terminal", () => {
    expect(isAfricaFundTerminal("completed")).toBe(true);
    expect(isAfricaFundTerminal("partial")).toBe(true);
    expect(isAfricaFundTerminal("onramp_processing")).toBe(false);
  });
});

describe("server-owned fiat deposits", () => {
  it("treats bridging as processing", () => {
    expect(isAfricaFundProcessing("bridging")).toBe(true);
  });

  it("prefers the server stage and derives one for older responses", () => {
    expect(africaFundStage({ status: "bridging", stage: "converting" })).toBe("converting");
    expect(africaFundStage({ status: "onramp_processing" })).toBe("paying");
    expect(africaFundStage({ status: "bridging" })).toBe("converting");
    expect(africaFundStage({ status: "completed" })).toBe("settled");
    expect(africaFundStage({ status: "failed" })).toBe("failed");
  });

  it("estimates the fiat amount from USD-base rates", () => {
    const fx = { base: "USD", rates: { EUR: 0.9, KES: 129 } };
    expect(estimateFiatFromStable("10", "EUR", fx)).toBe("9.00");
    expect(estimateFiatFromStable("10", "USD", null)).toBe("10.00");
  });

  it("returns null instead of inventing a missing rate", () => {
    expect(estimateFiatFromStable("10", "GBP", { base: "USD", rates: { EUR: 0.9 } })).toBeNull();
    expect(estimateFiatFromStable("", "EUR", { base: "USD", rates: { EUR: 0.9 } })).toBeNull();
  });
});
