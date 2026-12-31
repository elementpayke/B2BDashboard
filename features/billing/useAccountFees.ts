"use client";

import { useQuery } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import { ACCOUNT_FEE_MONTHS, accountFeesApi } from "@/lib/services/accountFees";

/**
 * This month's running estimate and past months' account fees. Read from the
 * aggregator on every call upstream, so no polling; a 5xx is an error state.
 */
export function useAccountFees(months: number = ACCOUNT_FEE_MONTHS) {
  return useQuery({
    queryKey: [QK.accountFees, months],
    queryFn: () => accountFeesApi.get(months),
    staleTime: 60_000,
    retry: false,
  });
}
