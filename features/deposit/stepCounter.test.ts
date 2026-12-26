import { describe, expect, it } from "vitest";
import { depositStepCounter, type DepositStepInput } from "./stepCounter";

const base: DepositStepInput = {
  locked: false,
  fiatAccount: false,
  fiatConverting: false,
  method: null,
  screen: "account",
  group: "country",
  stepIs2: false,
};

describe("depositStepCounter", () => {
  it("has no total until the method is chosen, then a fixed one", () => {
    expect(depositStepCounter(base)).toEqual({ position: 1, total: null });
    expect(depositStepCounter({ ...base, screen: "method" })).toEqual({ position: 2, total: null });
    expect(depositStepCounter({ ...base, screen: "country", method: "mobile" })).toEqual({ position: 3, total: 6 });
    expect(depositStepCounter({ ...base, screen: "amount", method: "mobile" })).toEqual({ position: 5, total: 6 });
  });

  it("USD account → mobile money never goes backwards (M-18)", () => {
    const steps = [
      depositStepCounter(base),
      depositStepCounter({ ...base, screen: "method", fiatAccount: true }),
      depositStepCounter({ ...base, screen: "country", fiatAccount: true, fiatConverting: true, method: "mobile" }),
      depositStepCounter({ ...base, screen: "provider", fiatAccount: true, fiatConverting: true, method: "mobile" }),
      depositStepCounter({ ...base, screen: "amount", fiatAccount: true, fiatConverting: true, method: "mobile" }),
      depositStepCounter({ ...base, screen: "review", fiatAccount: true, fiatConverting: true, method: "mobile" }),
    ];
    expect(steps.map((s) => s.position)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(steps.filter((s) => s.total !== null).map((s) => s.total))).toEqual(new Set([6]));
  });

  it("locked fiat account: Step 1, then N of 5 (M-08)", () => {
    const locked = { ...base, locked: true, fiatAccount: true };
    expect(depositStepCounter({ ...locked, screen: "method" })).toEqual({ position: 1, total: null });
    expect(
      depositStepCounter({ ...locked, screen: "country", fiatConverting: true, method: "mobile" }),
    ).toEqual({ position: 2, total: 5 });
  });

  it("bank details for a fiat account end the flow", () => {
    expect(depositStepCounter({ ...base, screen: "fiat", fiatAccount: true })).toEqual({ position: 3, total: 3 });
  });

  it("an off-path screen keeps its usual place instead of falling back to 1", () => {
    const r = depositStepCounter({ ...base, screen: "amount", method: "interac" });
    expect(r.position).toBe(5);
    expect(r.total).toBeGreaterThanOrEqual(r.position);
  });
});
