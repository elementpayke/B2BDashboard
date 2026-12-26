import { describe, expect, it } from "vitest";
import { amountInputValue, sanitizeAmountInput } from "./amountInput";

describe("sanitizeAmountInput", () => {
  it("keeps plain amounts, commas and one decimal point", () => {
    expect(sanitizeAmountInput("1,250.50")).toEqual({ value: "1,250.50", rejected: false });
    expect(sanitizeAmountInput("0.")).toEqual({ value: "0.", rejected: false });
    expect(sanitizeAmountInput("")).toEqual({ value: "", rejected: false });
  });

  it("drops a minus sign so a negative amount can't be typed", () => {
    expect(sanitizeAmountInput("-5")).toEqual({ value: "5", rejected: true });
  });

  it("drops letters, spaces and a second decimal point", () => {
    expect(sanitizeAmountInput("12a")).toEqual({ value: "12", rejected: true });
    expect(sanitizeAmountInput("1 000")).toEqual({ value: "1000", rejected: true });
    expect(sanitizeAmountInput("1.2.3")).toEqual({ value: "1.23", rejected: true });
    expect(sanitizeAmountInput("1e5")).toEqual({ value: "15", rejected: true });
  });
});

describe("amountInputValue", () => {
  it("reads the number, ignoring thousands commas", () => {
    expect(amountInputValue("1,250.50")).toBe(1250.5);
    expect(amountInputValue("0")).toBe(0);
  });

  it("is null until there is a number", () => {
    expect(amountInputValue("")).toBeNull();
    expect(amountInputValue(".")).toBeNull();
    expect(amountInputValue("  ")).toBeNull();
  });
});
