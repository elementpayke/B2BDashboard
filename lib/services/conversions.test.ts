import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiClient", () => ({
  apiEnvelope: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});
import {
  describeConversionRate,
  describeFiatFiatPath,
  filterCrossCurrencyFiatAccounts,
  formatConvertAmount,
  pickPreferredConvertAccountId,
  secondsUntilExpiry,
  validateConvertAmount,
} from "@/lib/services/conversions";

describe("validateConvertAmount", () => {
  it("accepts amounts at or above 1.00", () => {
    expect(validateConvertAmount("1")).toBe("1");
    expect(validateConvertAmount("25.50")).toBe("25.50");
  });

  it("rejects amounts below 1.00", () => {
    expect(() => validateConvertAmount("0.99")).toThrow(/Minimum convert amount/);
    expect(() => validateConvertAmount("")).toThrow(/Minimum convert amount/);
  });

  it("keeps fiat-to-fiat at 1.00 and bridged stablecoin at 5.00", () => {
    expect(validateConvertAmount("1.00")).toBe("1.00");
    expect(() => validateConvertAmount("4.99", 5)).toThrow(/Minimum convert amount is 5.00/);
    expect(validateConvertAmount("5.00", 5)).toBe("5.00");
  });
});

describe("pickPreferredConvertAccountId", () => {
  it("prefers the highest funded account", () => {
    expect(
      pickPreferredConvertAccountId([
        { id: "eur-empty", currency: "EUR", balanceAmount: 0 },
        { id: "usd-funded", currency: "USD", balanceAmount: 25 },
        { id: "gbp-small", currency: "GBP", balanceAmount: 2.92 },
      ]),
    ).toBe("usd-funded");
  });

  it("skips excluded ids", () => {
    expect(
      pickPreferredConvertAccountId(
        [
          { id: "a", currency: "EUR", balanceAmount: 10 },
          { id: "b", currency: "USD", balanceAmount: 5 },
        ],
        ["a"],
      ),
    ).toBe("b");
  });
});

describe("filterCrossCurrencyFiatAccounts", () => {
  it("drops same-currency destinations", () => {
    const rows = [
      { id: "1", currency: "EUR", balanceAmount: 0 },
      { id: "2", currency: "USD", balanceAmount: 10 },
      { id: "3", currency: "GBP", balanceAmount: 2 },
    ];
    expect(filterCrossCurrencyFiatAccounts(rows, "EUR", "1").map((a) => a.id)).toEqual([
      "2",
      "3",
    ]);
  });
});

describe("describeFiatFiatPath", () => {
  it("renders a direct fiat path", () => {
    expect(describeFiatFiatPath("EUR", "USD")).toBe("EUR → USD");
    expect(describeFiatFiatPath("EUR", "EUR")).toBeNull();
  });
});

describe("formatConvertAmount / describeConversionRate", () => {
  it("formats and describes a quote", () => {
    expect(formatConvertAmount("10")).toMatch(/10/);
    expect(
      describeConversionRate({
        id: "c1",
        status: "quoted",
        direction: "fiat_to_stable",
        source_account_id: "1",
        destination_account_id: "2",
        source_currency: "EUR",
        destination_currency: "USDC",
        source_amount: "10",
        destination_amount: "11",
        fee_amount: null,
        fee_currency: null,
        quote_id: "q1",
        order_id: null,
        ledger_journal_reference: null,
        expires_at: null,
      }),
    ).toContain("1 EUR");
  });
});

describe("secondsUntilExpiry", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("treats naive ISO timestamps as UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-12T17:18:00Z"));
    // Without the UTC fix this would parse as local and go negative in UTC+3.
    expect(secondsUntilExpiry("2026-08-12T17:21:00")).toBe(180);
    expect(secondsUntilExpiry("2026-08-12T17:21:00Z")).toBe(180);
  });
});

describe("conversionsApi.accept idempotency", () => {
  it("derives the default key from the quote id, so a retry deduplicates", async () => {
    const { conversionsApi } = await import("@/lib/services/conversions");
    const { apiEnvelope } = await import("@/lib/apiClient");
    const mocked = vi.mocked(apiEnvelope);
    mocked.mockResolvedValue({} as never);

    await conversionsApi.accept("q-123");
    await conversionsApi.accept("q-123");

    const keys = mocked.mock.calls.map(
      (call) => (call[3] as { headers?: Record<string, string> })?.headers?.["Idempotency-Key"],
    );
    expect(keys).toEqual(["conversion-accept:q-123", "conversion-accept:q-123"]);
  });

  it("still honours an explicit key", async () => {
    const { conversionsApi } = await import("@/lib/services/conversions");
    const { apiEnvelope } = await import("@/lib/apiClient");
    const mocked = vi.mocked(apiEnvelope);
    mocked.mockResolvedValue({} as never);

    await conversionsApi.accept("q-9", "caller-key");

    const opts = mocked.mock.calls[0][3] as { headers?: Record<string, string> };
    expect(opts.headers?.["Idempotency-Key"]).toBe("caller-key");
  });
});

describe("ledger convert has no client-side fiat list", () => {
  // The aggregator converts every fiat a customer can hold. A stale mirror of
  // its payout-rail list here hid KES/TZS/ZAR from Convert; keep it gone.
  it("does not export a ledger fiat allowlist", async () => {
    const mod = (await import("./conversions")) as Record<string, unknown>;
    expect(mod.LEDGER_FIAT_CURRENCIES).toBeUndefined();
    expect(mod.isLedgerFiatCurrency).toBeUndefined();
    expect(mod.needsUsdcBridge).toBeUndefined();
  });
});
