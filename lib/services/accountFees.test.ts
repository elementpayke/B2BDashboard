import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/apiClient";
import {
  accountFeeErrorCode,
  accountFeesApi,
  billingErrorKind,
  lineStatusView,
  periodStatusView,
  dateLabel,
  feeConsentFields,
  feeDayOfMonth,
  normalizeAccountFeeBilling,
  periodLabel,
} from "./accountFees";
import { buildCreateBankAccountPayload } from "./depositAccounts";

/** Shape from Mboka-Backend docs/api/ACCOUNT_FEES.md (`AccountFeeBillingOut`). */
function wire(overrides: Record<string, unknown> = {}) {
  return {
    billing_mode: "live",
    billed: true,
    current: {
      period: "2026-12",
      lines: [
        { account_id: "77", account_name: "Main EUR", currency: "EUR", monthly_fee: "2.00", amount: "1.16", days_billable: 18, days_in_period: 31 },
      ],
      totals: { EUR: "1.16" },
    },
    history: [
      {
        period: "2026-11",
        status: "all_charged",
        totals: { EUR: "2.00" },
        due_on: "2026-12-05",
        lines: [
          {
            account_id: "77", account_name: "Main EUR", currency: "EUR", monthly_fee: "2.00", amount: "2.00",
            days_billable: 30, days_in_period: 30, status: "charged", status_label: "Paid", mode: "live", due_on: "2026-12-05",
            charged_at: "2026-12-05T08:00:00Z",
          },
        ],
      },
    ],
    past_due: false,
    due_on: null,
    ...overrides,
  };
}

describe("normalizeAccountFeeBilling", () => {
  it("maps the documented response", () => {
    const b = normalizeAccountFeeBilling(wire());
    expect(b.billingMode).toBe("live");
    expect(b.pastDue).toBe(false);
    expect(b.current).toEqual({
      period: "2026-12",
      lines: [{ accountId: "77", accountName: "Main EUR", currency: "EUR", monthlyFee: "2.00", amount: "1.16", daysBillable: 18, daysInPeriod: 31 }],
      totals: [{ currency: "EUR", amount: "1.16" }],
    });
    expect(b.history[0]).toMatchObject({ period: "2026-11", status: "all_charged", dueOn: "2026-12-05" });
    expect(b.billed).toBe(true);
    expect(b.history[0].lines[0]).toMatchObject({ status: "charged", statusLabel: "Paid", mode: "live", chargedAt: "2026-12-05T08:00:00Z" });
  });

  it("falls back to '<CCY> account' when the account is unknown", () => {
    const raw = wire();
    raw.current.lines[0] = { ...raw.current.lines[0], account_id: null, account_name: "" } as never;
    const line = normalizeAccountFeeBilling(raw).current.lines[0];
    expect(line.accountId).toBeNull();
    expect(line.accountName).toBe("EUR account");
  });

  it("maps billed: false with no estimate", () => {
    const b = normalizeAccountFeeBilling(wire({ billed: false, current: { period: "2026-12", lines: [], totals: {} }, history: [] }));
    expect(b.billed).toBe(false);
    expect(b.current.lines).toEqual([]);
  });

  it("maps not_collected months and expired lines", () => {
    const raw = wire();
    const h = raw.history[0] as Record<string, unknown>;
    h.status = "not_collected";
    h.totals = {};
    (h.lines as Record<string, unknown>[])[0] = { ...(h.lines as Record<string, unknown>[])[0], status: "expired", status_label: "Not collected", charged_at: null };
    const month = normalizeAccountFeeBilling(raw).history[0];
    expect(month.status).toBe("not_collected");
    expect(month.totals).toEqual([]);
    expect(month.lines[0]).toMatchObject({ status: "expired", statusLabel: "Not collected" });
    expect(periodStatusView("not_collected")).toEqual({ label: "Not collected", tone: "neutral" });
    expect(lineStatusView("expired", null)).toEqual({ label: "Not collected", tone: "neutral" });
    expect(lineStatusView("pending", "Due")).toEqual({ label: "Due", tone: "warning" });
  });

  it("keeps a new status as unknown rather than failing the page", () => {
    const raw = wire();
    (raw.history[0] as Record<string, unknown>).status = "refunded";
    expect(normalizeAccountFeeBilling(raw).history[0].status).toBe("unknown");
  });

  it.each([
    ["not an object", null],
    ["an array", []],
    ["an unknown billing mode", wire({ billing_mode: "maybe" })],
    ["a missing billing mode", wire({ billing_mode: undefined })],
    ["past_due not a boolean", wire({ past_due: "no" })],
    ["a missing billed flag", wire({ billed: undefined })],
    ["billed not a boolean", wire({ billed: "yes" })],
    ["no current block", wire({ current: null })],
    ["current lines not a list", wire({ current: { period: "2026-12", lines: {}, totals: {} } })],
    ["missing current totals", wire({ current: { period: "2026-12", lines: [] } })],
    ["a non-numeric total", wire({ current: { period: "2026-12", lines: [], totals: { EUR: "abc" } } })],
    ["an empty total", wire({ current: { period: "2026-12", lines: [], totals: { EUR: "" } } })],
    ["history not a list", wire({ history: null })],
    ["a bad history month", wire({ history: [{ period: "Nov", status: "pending", totals: {}, lines: [] }] })],
    [
      "a line amount that isn't money",
      wire({
        current: {
          period: "2026-12",
          lines: [{ account_id: "1", account_name: "A", currency: "EUR", monthly_fee: "2.00", amount: null, days_billable: 1, days_in_period: 31 }],
          totals: { EUR: "0.06" },
        },
      }),
    ],
    [
      "more days billed than in the month",
      wire({
        current: {
          period: "2026-12",
          lines: [{ account_id: "1", account_name: "A", currency: "EUR", monthly_fee: "2.00", amount: "2.00", days_billable: 40, days_in_period: 31 }],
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

  it("calls the billing route through the proxy with months", async () => {
    const fetchMock = stubFetch(200, { status: "success", message: "ok", data: wire() });
    const b = await accountFeesApi.get(6);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/mboka/v1/billing/account-fees?months=6");
    expect(b.current.totals).toEqual([{ currency: "EUR", amount: "1.16" }]);
  });

  it("throws on a 502 instead of returning an empty bill", async () => {
    stubFetch(502, { status: "error", message: "Account fees are unavailable.", data: { code: "account_fees_unavailable" } });
    await expect(accountFeesApi.get()).rejects.toMatchObject({ status: 502 });
  });

  it("throws when a success envelope carries malformed data", async () => {
    stubFetch(200, { status: "success", message: "ok", data: { billing_mode: "live" } });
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
  it("reads the two account-opening codes", () => {
    expect(accountFeeErrorCode(new ApiRequestError("x", 409, { code: "account_fees_past_due", message: "x" }))).toBe("account_fees_past_due");
    expect(accountFeeErrorCode(new ApiRequestError("x", 422, { code: "account_fee_ack_required", message: "x" }))).toBe("account_fee_ack_required");
    expect(accountFeeErrorCode(new ApiRequestError("x", 403, { code: "account_fee_ack_not_allowed", message: "x" }))).toBe("account_fee_ack_not_allowed");
  });

  it("ignores anything else", () => {
    expect(accountFeeErrorCode(new ApiRequestError("x", 409, { code: "other" }))).toBeNull();
    expect(accountFeeErrorCode(new ApiRequestError("x", 500, { code: "account_fees_past_due" }))).toBeNull();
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
  it("labels months and dates without time zone drift", () => {
    expect(periodLabel("2026-11")).toBe("November 2026");
    expect(periodLabel(null)).toBe("This month");
    expect(dateLabel("2026-12-05")).toBe("5 December 2026");
    expect(dateLabel("soon")).toBeNull();
  });

  it("derives the fee day from the API's dates", () => {
    const b = normalizeAccountFeeBilling(wire());
    expect(feeDayOfMonth(b)).toBe("5th");
    expect(feeDayOfMonth({ ...b, dueOn: "2027-01-02" })).toBe("2nd");
    expect(feeDayOfMonth({ dueOn: null, history: [] })).toBeNull();
  });
});
