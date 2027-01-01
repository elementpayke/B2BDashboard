// Fixtures for stories and tests only (normalized shape).
import type { AccountFeeBilling } from "@/lib/services/accountFees";

export const BILLING: AccountFeeBilling = {
  current: {
    period: "2026-12",
    lines: [
      { accountId: "77", accountName: "Main EUR", currency: "EUR", monthlyFee: "2.00", amount: "2.00" },
      { accountId: "81", accountName: "Payroll USD", currency: "USD", monthlyFee: "2.00", amount: "2.00" },
      { accountId: "82", accountName: "Ops USD", currency: "USD", monthlyFee: "2.00", amount: "2.00" },
    ],
    totals: [
      { currency: "EUR", amount: "2.00" },
      { currency: "USD", amount: "4.00" },
    ],
  },
};

export const EMPTY_BILLING: AccountFeeBilling = {
  current: { period: "2026-12", lines: [], totals: [] },
};
