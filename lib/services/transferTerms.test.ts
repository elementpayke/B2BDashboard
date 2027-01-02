import { describe, expect, it } from "vitest";
import {
  bankInstructionsText,
  feeOnTopUsd,
  formatCountdown,
  formatLimitsLine,
  limitViolation,
  limitViolationAcrossCurrencies,
  maxSendableAmount,
  providerLimits,
  receiveMinDeposit,
  totalWithFee,
  withMinDeposit,
} from "./transferTerms";
import { insufficientBalanceMessage } from "@/lib/services/balances";

const providers = [
  { code: "MPESA", name: "M-Pesa", enabled: true, min_amount: "100", max_amount: "150000", currency: "KES" },
  { code: "AIRTEL", name: "Airtel Money", enabled: true, min_amount: 50, max_amount: 70000 },
  { code: "KCB", name: "KCB Bank", enabled: true },
];

describe("providerLimits", () => {
  it("uses the chosen provider's published limits", () => {
    expect(providerLimits(providers, "M-Pesa", "KES")).toEqual({ min: 100, max: 150000, currency: "KES" });
    expect(providerLimits(providers, "airtel", "KES")).toEqual({ min: 50, max: 70000, currency: "KES" });
  });

  it("falls back to the widest range across providers when none is chosen", () => {
    expect(providerLimits(providers, "", "KES")).toEqual({ min: 50, max: 150000, currency: "KES" });
  });

  it("never merges bounds published in different currencies", () => {
    const mixed = [
      { code: "A", name: "A", enabled: true, min_amount: 100, max_amount: 1000, currency: "KES" },
      { code: "B", name: "B", enabled: true, min_amount: 5, max_amount: 50, currency: "USD" },
    ];
    expect(providerLimits(mixed, "", "KES")).toBeNull();
    expect(providerLimits(mixed, "stale-name", "KES")).toBeNull();
    expect(providerLimits(mixed, "B", "KES")).toEqual({ min: 5, max: 50, currency: "USD" });
  });

  it("returns null when the catalog publishes no limits — never a guess", () => {
    expect(providerLimits([providers[2]], "KCB Bank", "KES")).toBeNull();
    expect(providerLimits(null, "", "KES")).toBeNull();
  });

  it("ignores junk values", () => {
    expect(
      providerLimits([{ code: "X", name: "X", enabled: true, min_amount: "abc", max_amount: 0 }], "X", "KES"),
    ).toBeNull();
  });
});

describe("formatLimitsLine / limitViolation", () => {
  const limits = { min: 100, max: 150000, currency: "KES" };

  it("formats either side", () => {
    expect(formatLimitsLine(limits)).toBe("Min KES 100 · Max KES 150,000");
    expect(formatLimitsLine({ ...limits, min: null })).toBe("Max KES 150,000");
    expect(formatLimitsLine({ min: 1001, max: null, currency: "XAF" })).toBe("Min XAF 1,001");
    expect(formatLimitsLine(null)).toBeNull();
  });

  it("ignores unpublished max_amount 0 from catalog", () => {
    expect(
      providerLimits(
        [{ code: "MTN", name: "MTN", enabled: true, min_amount: 1001, max_amount: 0, currency: "XAF" }],
        "MTN",
        "XAF",
      ),
    ).toEqual({ min: 1001, max: null, currency: "XAF" });
    expect(
      formatLimitsLine(
        providerLimits(
          [{ code: "MTN", name: "MTN", enabled: true, min_amount: 1001, max_amount: 0, currency: "XAF" }],
          "MTN",
          "XAF",
        ),
      ),
    ).toBe("Min XAF 1,001");
  });

  it("flags amounts outside the range only", () => {
    expect(limitViolation("", limits)).toBeNull();
    expect(limitViolation("5000", limits)).toBeNull();
    expect(limitViolation("50", limits)).toBe("Minimum is KES 100 per transaction.");
    expect(limitViolation("200,000", limits)).toMatch(/^Maximum is KES 150,000 per transaction/);
    expect(limitViolation("50", null)).toBeNull();
  });
});

describe("limitViolationAcrossCurrencies", () => {
  // BWP 150–9,500, with an indicative rate of 13.5 BWP per 1 USD.
  const bwpLimits = { min: 150, max: 9500, currency: "BWP" };
  const rate = 13.5;

  it("checks directly when typed in the limits' own currency", () => {
    expect(limitViolationAcrossCurrencies("50", "BWP", bwpLimits, rate)).toBe(
      "Minimum is BWP 150 per transaction.",
    );
    expect(limitViolationAcrossCurrencies("1000", "BWP", bwpLimits, rate)).toBeNull();
  });

  it("converts a USD-typed amount before checking", () => {
    // 12,334,444 USD is nowhere near 703.70 USD (9,500 / 13.5) — over max.
    expect(limitViolationAcrossCurrencies("12334444", "USD", bwpLimits, rate)).toMatch(
      /^Maximum is BWP 9,500 per transaction/,
    );
    // 700 USD * 13.5 = 9,450 BWP — inside the range.
    expect(limitViolationAcrossCurrencies("700", "USD", bwpLimits, rate)).toBeNull();
    // 5 USD * 13.5 = 67.5 BWP — under the minimum.
    expect(limitViolationAcrossCurrencies("5", "USD", bwpLimits, rate)).toBe(
      "Minimum is BWP 150 per transaction.",
    );
  });

  it("skips the check when there is no rate to convert with", () => {
    expect(limitViolationAcrossCurrencies("12334444", "USD", bwpLimits, null)).toBeNull();
  });

  it("converts a local-typed amount against a USD-denominated limit", () => {
    const usdLimits = { min: null, max: 100, currency: "USD" };
    // 1,500 KES / 13.5 = ~111.11 USD — over a USD 100 max.
    expect(limitViolationAcrossCurrencies("1500", "KES", usdLimits, 13.5)).toMatch(
      /^Maximum is USD 100 per transaction/,
    );
    // 1,000 KES / 13.5 = ~74.07 USD — inside the range.
    expect(limitViolationAcrossCurrencies("1000", "KES", usdLimits, 13.5)).toBeNull();
  });

  it("skips a currency pair the rate can't bridge", () => {
    const eurLimits = { min: 10, max: 100, currency: "EUR" };
    expect(limitViolationAcrossCurrencies("5000", "KES", eurLimits, 13.5)).toBeNull();
  });

  it("returns null without published limits", () => {
    expect(limitViolationAcrossCurrencies("12334444", "USD", null, rate)).toBeNull();
  });
});

describe("feeOnTopUsd", () => {
  it("parses a quoted fee, commas and all", () => {
    expect(feeOnTopUsd("17.50")).toBe(17.5);
    expect(feeOnTopUsd("1,250.00")).toBe(1250);
    expect(feeOnTopUsd(17.5)).toBe(17.5);
  });

  it("falls back to zero rather than blocking on a fee nobody quoted", () => {
    expect(feeOnTopUsd(null)).toBe(0);
    expect(feeOnTopUsd(undefined)).toBe(0);
    expect(feeOnTopUsd("")).toBe(0);
    expect(feeOnTopUsd("n/a")).toBe(0);
    expect(feeOnTopUsd("0.00")).toBe(0);
    expect(feeOnTopUsd(-5)).toBe(0);
  });
});

describe("totalWithFee", () => {
  it("sums without accumulating binary noise", () => {
    expect(totalWithFee(0.1, 0.2)).toBe(0.3);
    expect(totalWithFee(7000, 17.5)).toBe(7017.5);
    expect(totalWithFee(7000, 0)).toBe(7000);
  });
});

describe("maxSendableAmount", () => {
  it("picks the smaller of the known USD candidates", () => {
    expect(maxSendableAmount([703.7, 500], "USD", null)).toBe("500.00");
    expect(maxSendableAmount([null, 500], "USD", null)).toBe("500.00");
    expect(maxSendableAmount([703.7, null], "USD", null)).toBe("703.70");
  });

  it("returns null with nothing known, or no rate to show it in local currency", () => {
    expect(maxSendableAmount([null, null], "USD", null)).toBeNull();
    expect(maxSendableAmount([100], "BWP", null)).toBeNull();
  });

  it("converts into the local currency when that's what's typed", () => {
    expect(maxSendableAmount([100], "BWP", 13.5)).toBe("1350.00");
  });

  // Regression: a wallet balance often carries more precision than its
  // rounded "Available 34.74 USDC" display. Filling Max with the
  // round-to-nearest figure (34.74) would read as exactly equal to that
  // display but actually exceed the real 34.7398 balance, tripping
  // insufficientBalanceMessage against the very number Max just filled.
  it("never fills a figure that fails its own balance check", () => {
    const trueBalance = 34.7398;
    const filled = maxSendableAmount([trueBalance], "USD", null);
    expect(filled).toBe("34.73");
    expect(
      insufficientBalanceMessage({
        amount: filled!,
        balance: { available: String(trueBalance), currency: "USDC" },
        currency: "USDC",
      }),
    ).toBeNull();
  });

  // Same guarantee when the display currency is worth more than a dollar
  // (rate < 1) — flooring must still apply after the multiply, not before,
  // or the converted figure can round back to more USD than is available.
  it("never fills a figure that fails its own check with a sub-1 rate", () => {
    const usdBalance = 1.06;
    const rate = 0.92; // units of local currency per 1 USD
    const filled = maxSendableAmount([usdBalance], "LOCAL", rate);
    expect(filled).toBe("0.97");
    const backToUsd = (Number(filled) / rate).toFixed(2);
    expect(Number(backToUsd)).toBeLessThanOrEqual(usdBalance);
  });

  // The fee rides on top of the amount, so Max must leave room to pay it.
  it("leaves room for the fee", () => {
    expect(maxSendableAmount([7017.5], "USD", null, "17.50")).toBe("7000.00");
    expect(maxSendableAmount([7017.5], "USD", null)).toBe("7017.50");
  });

  it("never fills a figure that fails the fee-aware balance check", () => {
    const trueBalance = 7017.5;
    const fee = "17.50";
    const filled = maxSendableAmount([trueBalance], "USD", null, fee);
    expect(
      insufficientBalanceMessage({
        amount: filled!,
        balance: { available: String(trueBalance), currency: "USDT" },
        currency: "USDT",
        fee,
      }),
    ).toBeNull();
  });

  it("offers no Max at all when the fee would eat the whole balance", () => {
    expect(maxSendableAmount([17.5], "USD", null, "17.50")).toBeNull();
    expect(maxSendableAmount([10], "USD", null, "17.50")).toBeNull();
  });

  it("ignores a fee it has not been quoted", () => {
    expect(maxSendableAmount([500], "USD", null, null)).toBe("500.00");
    expect(maxSendableAmount([500], "USD", null, "")).toBe("500.00");
    expect(maxSendableAmount([500], "USD", null, "0")).toBe("500.00");
  });
});

describe("formatCountdown", () => {
  const now = Date.parse("2026-10-14T12:00:00Z");
  it("counts down to the quote expiry", () => {
    expect(formatCountdown("2026-10-14T12:04:05Z", now)).toBe("4:05");
    expect(formatCountdown("2026-10-14T11:59:00Z", now)).toBe("0:00");
    expect(formatCountdown(null, now)).toBeNull();
    expect(formatCountdown("not a date", now)).toBeNull();
    expect(formatCountdown("2026-10-14T12:04:05", now)).toBe("4:05");
  });
});

describe("bankInstructionsText", () => {
  it("leads with the exact amount and lists every detail", () => {
    expect(
      bankInstructionsText({
        amount: "5,000",
        currency: "KES",
        rows: [
          { k: "Account number", v: "0100234567" },
          { k: "Reference", v: "MBK-7Q4K2" },
        ],
        arrival: "Within minutes",
      }),
    ).toBe("Pay exactly 5,000 KES\nAccount number: 0100234567\nReference: MBK-7Q4K2\nArrival: Within minutes");
  });
});

describe("minimum deposit", () => {
  it("raises a lower provider minimum and keeps the maximum", () => {
    expect(withMinDeposit({ min: 50, max: 250000, currency: "KES" }, 660, "kes")).toEqual({
      min: 660,
      max: 250000,
      currency: "KES",
    });
  });

  it("keeps a higher provider minimum", () => {
    expect(withMinDeposit({ min: 150, max: null, currency: "BWP" }, 78, "BWP")?.min).toBe(150);
  });

  it("stands alone when the provider publishes nothing usable", () => {
    const expected = { min: 4.8, max: null, currency: "EUR" };
    expect(withMinDeposit(null, "4.8", "EUR")).toEqual(expected);
    expect(withMinDeposit({ min: 1, max: 900, currency: "USD" }, 4.8, "EUR")).toEqual(expected);
  });

  it("leaves limits alone when no minimum is published", () => {
    const limits = { min: 50, max: null, currency: "KES" };
    expect(withMinDeposit(limits, null, "KES")).toBe(limits);
    expect(receiveMinDeposit(undefined, "USDC")).toBeNull();
  });

  it("checks the receive side for dollar assets only", () => {
    expect(limitViolation("4.99", receiveMinDeposit(5, "usdt"))).toBe("Minimum is USDT 5 per transaction.");
    expect(limitViolation("5", receiveMinDeposit(5, "USD"))).toBeNull();
    expect(receiveMinDeposit(5, "EURC")).toBeNull();
  });
});
