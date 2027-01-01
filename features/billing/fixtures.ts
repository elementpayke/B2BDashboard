// Fixtures for stories and tests only (normalized shape, values from the
// example in Mboka-Backend docs/api/ACCOUNT_FEES.md).
import type { AccountFeeBilling } from "@/lib/services/accountFees";

export const LIVE_BILLING: AccountFeeBilling = {
  billingMode: "live",
  billed: true,
  current: {
    period: "2026-12",
    lines: [
      { accountId: "77", accountName: "Main EUR", currency: "EUR", monthlyFee: "2.00", amount: "1.16", daysBillable: 18, daysInPeriod: 31 },
      { accountId: "81", accountName: "Payroll USD", currency: "USD", monthlyFee: "3.00", amount: "3.00", daysBillable: 31, daysInPeriod: 31 },
    ],
    totals: [
      { currency: "EUR", amount: "1.16" },
      { currency: "USD", amount: "3.00" },
    ],
  },
  history: [
    {
      period: "2026-11",
      status: "all_charged",
      totals: [{ currency: "EUR", amount: "2.00" }],
      dueOn: "2026-12-05",
      lines: [
        {
          accountId: "77", accountName: "Main EUR", currency: "EUR", monthlyFee: "2.00", amount: "2.00",
          daysBillable: 30, daysInPeriod: 30, status: "charged", statusLabel: "Paid", mode: "live", dueOn: "2026-12-05", chargedAt: "2026-12-05T08:00:00Z",
        },
      ],
    },
    {
      period: "2026-10",
      status: "some_failed",
      totals: [{ currency: "EUR", amount: "2.00" }, { currency: "USD", amount: "1.45" }],
      dueOn: "2026-11-05",
      lines: [
        {
          accountId: "77", accountName: "Main EUR", currency: "EUR", monthlyFee: "2.00", amount: "2.00",
          daysBillable: 31, daysInPeriod: 31, status: "charged", statusLabel: "Paid", mode: "live", dueOn: "2026-11-05", chargedAt: "2026-11-05T08:00:00Z",
        },
        {
          accountId: "81", accountName: "Payroll USD", currency: "USD", monthlyFee: "3.00", amount: "1.45",
          daysBillable: 15, daysInPeriod: 31, status: "failed", statusLabel: "Couldn't take", mode: "live", dueOn: "2026-11-05", chargedAt: null,
        },
      ],
    },
  ],
  pastDue: false,
  dueOn: null,
};

export const PAST_DUE_BILLING: AccountFeeBilling = {
  ...LIVE_BILLING,
  history: [{ ...LIVE_BILLING.history[1], status: "past_due" }],
  pastDue: true,
  dueOn: "2027-01-05",
};

export const DRY_RUN_BILLING: AccountFeeBilling = {
  ...LIVE_BILLING,
  billingMode: "dry_run",
  history: [
    {
      ...LIVE_BILLING.history[0],
      status: "dry_run",
      lines: LIVE_BILLING.history[0].lines.map((l) => ({ ...l, status: "dry_run" as const, statusLabel: "Preview", mode: "dry_run" as const, chargedAt: null })),
    },
  ],
};

export const OFF_BILLING: AccountFeeBilling = { ...LIVE_BILLING, billingMode: "off", history: [] };

/** Fees aren't charged for this business: no estimate, an old not-collected month. */
export const NOT_BILLED: AccountFeeBilling = {
  billingMode: "live",
  billed: false,
  current: { period: "2026-12", lines: [], totals: [] },
  history: [
    {
      period: "2026-08",
      status: "not_collected",
      totals: [],
      dueOn: "2026-09-05",
      lines: [
        {
          accountId: "81", accountName: "Payroll USD", currency: "USD", monthlyFee: "3.00", amount: "3.00",
          daysBillable: 31, daysInPeriod: 31, status: "expired", statusLabel: "Not collected", mode: "live", dueOn: "2026-09-05", chargedAt: null,
        },
      ],
    },
  ],
  pastDue: false,
  dueOn: null,
};

export const EMPTY_BILLING: AccountFeeBilling = {
  billingMode: "live",
  billed: true,
  current: { period: "2026-12", lines: [], totals: [] },
  history: [],
  pastDue: false,
  dueOn: null,
};
