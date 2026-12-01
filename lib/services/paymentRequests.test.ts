import { describe, expect, it } from "vitest";
import {
  normalizePaymentRequest,
  normalizePaymentRequestList,
  paymentRequestPhase,
} from "./paymentRequests";

describe("paymentRequestPhase", () => {
  it.each([
    ["awaiting_payer", "sent"],
    ["processing", "sent"],
    ["pending_settlement", "sent"],
    ["settled", "paid"],
    ["expired", "expired"],
    ["failed", "failed"],
    ["cancelled", "failed"],
    [null, "sent"],
  ])("%s → %s", (status, phase) => {
    expect(paymentRequestPhase(status)).toBe(phase);
  });
});

describe("normalizePaymentRequest", () => {
  it("coerces ids and amounts to strings and lowercases status", () => {
    expect(
      normalizePaymentRequest({ id: 7, account_id: 3, status: "SETTLED", amount: 12.5, currency: "cad", method: "Interac" }),
    ).toMatchObject({ id: "7", account_id: "3", status: "settled", amount: "12.5", currency: "CAD", method: "interac" });
  });

  it("drops rows without an id or status (fail closed)", () => {
    expect(normalizePaymentRequest({ status: "settled" })).toBeNull();
    expect(normalizePaymentRequest({ id: "1" })).toBeNull();
    expect(normalizePaymentRequest("nope")).toBeNull();
  });

  it("never invents an amount", () => {
    expect(normalizePaymentRequest({ id: "1", status: "awaiting_payer" })?.amount).toBeNull();
  });
});

describe("normalizePaymentRequestList", () => {
  it("keeps readable rows only", () => {
    expect(normalizePaymentRequestList({ payment_requests: [{ id: "1", status: "settled" }, { bad: true }] })).toHaveLength(1);
  });

  it("throws when the list shape is wrong", () => {
    expect(() => normalizePaymentRequestList({})).toThrow();
  });
});
