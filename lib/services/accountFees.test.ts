import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import {
  accountFeeErrorCode,
  accountFeesApi,
  billingErrorKind,
  feeConsentFields,
  normalizeAccountFeeBilling,
  periodLabel,
} from "./accountFees";
import { buildCreateBankAccountPayload } from "./depositAccounts";

/** Shape from Mboka-Backend `AccountFeeBillingOut`: the fee always applies, charged by the banking partner. */
function wire(overrides: Record<string, unknown> = {}) {
  return {
    billed: true,
    current: {
      period: "2026-12",
      lines: [
        { account_id: "77", account_name: "Main EUR", currency: "EUR", monthly_fee: "2.00", amount: "2.00" },
        { account_id: "81", account_name: "Payroll USD", currency: "USD", monthly_fee: "2.00", amount: "2.00" },
      ],
      totals: { USD: "2.00", EUR: "2.00" },
    },
    charges: [],
    ...overrides,
  };
}

describe("normalizeAccountFeeBilling", () => {
  it("maps this month's per-account fees and totals", () => {
    expect(normalizeAccountFeeBilling(wire())).toEqual({
      current: {
        period: "2026-12",
        lines: [
          { accountId: "77", accountName: "Main EUR", currency: "EUR", monthlyFee: "2.00", amount: "2.00" },
          { accountId: "81", accountName: "Payroll USD", currency: "USD", monthlyFee: "2.00", amount: "2.00" },
        ],
        totals: [
          { currency: "EUR", amount: "2.00" },
          { currency: "USD", amount: "2.00" },
        ],
      },
    });
  });

  it("falls back to '<CCY> account' when the account is unknown", () => {
    const raw = wire();
    raw.current.lines[0] = { ...raw.current.lines[0], account_id: null, account_name: "" } as never;
    const line = normalizeAccountFeeBilling(raw).current.lines[0];
    expect(line.accountId).toBeNull();
    expect(line.accountName).toBe("EUR account");
  });

  it("ignores day counts and legacy billing fields instead of failing", () => {
    const raw = wire({ billing_mode: "live", past_due: false, due_on: null, history: [] });
    raw.current.lines[0] = { ...raw.current.lines[0], days_billable: 18, days_in_period: 31 } as never;
    const b = normalizeAccountFeeBilling(raw);
    expect(Object.keys(b)).toEqual(["current"]);
    expect(Object.keys(b.current.lines[0]).sort()).toEqual(["accountId", "accountName", "amount", "currency", "monthlyFee"]);
  });

  it.each([
    ["not an object", null],
    ["an array", []],
    ["no current block", wire({ current: null })],
    ["a bad month", wire({ current: { period: "Dec", lines: [], totals: {} } })],
    ["current lines not a list", wire({ current: { period: "2026-12", lines: {}, totals: {} } })],
    ["missing current totals", wire({ current: { period: "2026-12", lines: [] } })],
    ["a non-numeric total", wire({ current: { period: "2026-12", lines: [], totals: { EUR: "abc" } } })],
    ["an empty total", wire({ current: { period: "2026-12", lines: [], totals: { EUR: "" } } })],
    [
      "a line amount that isn't money",
      wire({
        current: {
          period: "2026-12",
          lines: [{ account_id: "1", account_name: "A", currency: "EUR", monthly_fee: "2.00", amount: null }],
          totals: { EUR: "2.00" },
        },
      }),
    ],
    [
      "a bad line currency",
      wire({
        current: {
          period: "2026-12",
          lines: [{ account_id: "1", account_name: "A", currency: "e u r", monthly_fee: "2.00", amount: "2.00" }],
          totals: { EUR: "2.00" },
        },
      }),
    ],
  ])("fails closed on %s", (_label, raw) => {
    expect(() => normalizeAccountFeeBilling(raw)).toThrow(ApiRequestError);
  });
});

describe("accountFeesApi.get", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(status: number, body: unknown) {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("calls the billing route through the proxy", async () => {
    const fetchMock = stubFetch(200, { status: "success", message: "ok", data: wire() });
    const b = await accountFeesApi.get();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/mboka/v1/billing/account-fees");
    expect(b.current.totals).toEqual([
      { currency: "EUR", amount: "2.00" },
      { currency: "USD", amount: "2.00" },
    ]);
  });

  it("throws on a 502 instead of returning an empty bill", async () => {
    stubFetch(502, { status: "error", message: "Account fees are unavailable.", data: { code: "account_fees_unavailable" } });
    await expect(accountFeesApi.get()).rejects.toMatchObject({ status: 502 });
  });

  it("throws when a success envelope carries malformed data", async () => {
    stubFetch(200, { status: "success", message: "ok", data: { billed: true } });
    await expect(accountFeesApi.get()).rejects.toBeInstanceOf(ApiRequestError);
  });
});

describe("billingErrorKind", () => {
  it("maps the billing endpoint's codes", () => {
    expect(billingErrorKind(new ApiRequestError("x", 404, { code: "account_fees_not_set_up" }))).toBe("not_set_up");
    expect(billingErrorKind(new ApiRequestError("x", 403, { code: "account_fees_forbidden" }))).toBe("forbidden");
    expect(billingErrorKind(new ApiRequestError("x", 403, null))).toBe("forbidden");
    expect(billingErrorKind(new ApiRequestError("x", 502, { code: "account_fees_unavailable" }))).toBe("unavailable");
  });

  it("treats any other 404 and anything else as unavailable", () => {
    expect(billingErrorKind(new ApiRequestError("Not Found", 404, null))).toBe("unavailable");
    expect(billingErrorKind(new ApiRequestError("x", 404, { code: "something_else" }))).toBe("unavailable");
    expect(billingErrorKind(new Error("boom"))).toBe("unavailable");
  });
});

describe("accountFeeErrorCode", () => {
  it("reads the account-opening codes", () => {
    expect(accountFeeErrorCode(new ApiRequestError("x", 422, { code: "account_fee_ack_required", message: "x" }))).toBe("account_fee_ack_required");
    expect(accountFeeErrorCode(new ApiRequestError("x", 403, { code: "account_fee_ack_not_allowed", message: "x" }))).toBe("account_fee_ack_not_allowed");
  });

  it("ignores anything else", () => {
    expect(accountFeeErrorCode(new ApiRequestError("x", 409, { code: "other" }))).toBeNull();
    // Fees are charged by the banking partner: a past-due code is no longer ours to explain.
    expect(accountFeeErrorCode(new ApiRequestError("x", 409, { code: "account_fees_past_due" }))).toBeNull();
    expect(accountFeeErrorCode(new ApiRequestError("x", 500, { code: "account_fee_ack_required" }))).toBeNull();
    expect(accountFeeErrorCode(new ApiRequestError("x", 422, null))).toBeNull();
    expect(accountFeeErrorCode(new Error("x"))).toBeNull();
  });
});

describe("fee consent on account opening", () => {
  it("adds fee_acknowledged and fee_schedule_version only when consented", () => {
    expect(feeConsentFields(null)).toEqual({});
    expect(feeConsentFields({ feeAcknowledged: true, feeScheduleVersion: "v3" })).toEqual({ fee_acknowledged: true, fee_schedule_version: "v3" });
    expect(feeConsentFields({ feeAcknowledged: true, feeScheduleVersion: null })).toEqual({ fee_acknowledged: true });
    // Never truncated: a version over the backend's 64 limit is dropped.
    expect(feeConsentFields({ feeAcknowledged: true, feeScheduleVersion: "v".repeat(64) })).toEqual({ fee_acknowledged: true, fee_schedule_version: "v".repeat(64) });
    expect(feeConsentFields({ feeAcknowledged: true, feeScheduleVersion: "v".repeat(65) })).toEqual({ fee_acknowledged: true });
  });

  it("puts the consent in the bank account create body", () => {
    expect(
      buildCreateBankAccountPayload(
        { currency: "eur", accountName: "Ops", feeConsent: { feeAcknowledged: true, feeScheduleVersion: "2026-12" } },
        ["EUR"],
      ),
    ).toEqual({ currency: "EUR", account_name: "Ops", fee_acknowledged: true, fee_schedule_version: "2026-12" });
    expect(buildCreateBankAccountPayload({ currency: "EUR" }, ["EUR"])).toEqual({ currency: "EUR" });
  });
});

describe("presentation", () => {
  it("labels months", () => {
    expect(periodLabel("2026-11")).toBe("November 2026");
    expect(periodLabel(null)).toBe("This month");
  });
});
