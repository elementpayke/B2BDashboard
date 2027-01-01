"use client";

import { useQuery } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import { accountFeesApi } from "@/lib/services/accountFees";

/**
 * This month's monthly maintenance fee per currency account. Read upstream on
 * every call, so no polling; a 5xx is an error state.
 */
export function useAccountFees() {
  return useQuery({
    queryKey: [QK.accountFees],
    queryFn: () => accountFeesApi.get(),
    staleTime: 60_000,
    retry: false,
  });
}
