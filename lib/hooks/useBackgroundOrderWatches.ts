"use client";

/**
 * Poll merchant orders in the background after the send/deposit/detail modal
 * closes, so Home activity and status badges update without a full refresh.
 *
 * Shares `[QK.orderStatus, id]` with `useOrderStatus` so the success screen and
 * the background watcher never double-hit the API for the same id.
 */

import { QK } from "@/lib/api/queryKeys";
import { useEffect, useMemo, useRef } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import {
  applyOrderStatusToCaches,
  invalidateCachesOnOrderTerminal,
} from "@/lib/hooks/orderStatusSideEffects";
import {
  FROZEN_POLL_MS,
  isPollingHaltStatus,
  nextPollIntervalMs,
} from "@/lib/orderStatusPolling";
import { sanitizeMerchantOrderId } from "@/lib/orders/watchedOrderIds";
import { ordersApi } from "@/lib/services/orders";

export type UseBackgroundOrderWatchesOptions = {
  /** Drop an id from parent state once it reaches a terminal status. */
  onTerminal?: (merchantOrderId: number) => void;
};

export type UseBackgroundOrderWatchesResult = {
  /** True while at least one watched order is still non-terminal. */
  hasActive: boolean;
  /** Sanitized ids currently being queried. */
  activeIds: number[];
};

export function useBackgroundOrderWatches(
  orderIds: readonly number[],
  options: UseBackgroundOrderWatchesOptions = {},
): UseBackgroundOrderWatchesResult {
  const { onTerminal } = options;
  const queryClient = useQueryClient();
  const attemptByIdRef = useRef<Map<number, number>>(new Map());
  const lastStatusByIdRef = useRef<Map<number, string>>(new Map());

  const activeIds = useMemo(() => {
    const out: number[] = [];
    for (const raw of orderIds) {
      const id = sanitizeMerchantOrderId(raw);
      if (id == null || out.includes(id)) continue;
      out.push(id);
    }
    return out;
  }, [orderIds]);

  const queries = useQueries({
    queries: activeIds.map((merchantOrderId) => ({
      queryKey: [QK.orderStatus, merchantOrderId] as const,
      queryFn: () => ordersApi.get(merchantOrderId),
      enabled: true,
      retry: false,
      staleTime: 0,
      refetchIntervalInBackground: true,
      refetchInterval: (q: { state: { data?: { status?: string } | undefined } }) => {
        const status = q.state.data?.status;
        if (isPollingHaltStatus(status)) return false;
        if (status === "frozen") return FROZEN_POLL_MS;
        const prev = attemptByIdRef.current.get(merchantOrderId) ?? 0;
        const next = prev + 1;
        attemptByIdRef.current.set(merchantOrderId, next);
        return nextPollIntervalMs(next);
      },
    })),
  });

  useEffect(() => {
    for (const id of activeIds) {
      if (!attemptByIdRef.current.has(id)) attemptByIdRef.current.set(id, 0);
    }
    for (const key of [...attemptByIdRef.current.keys()]) {
      if (!activeIds.includes(key)) {
        attemptByIdRef.current.delete(key);
        lastStatusByIdRef.current.delete(key);
      }
    }
  }, [activeIds]);

  useEffect(() => {
    queries.forEach((query, index) => {
      const order = query.data;
      const merchantOrderId = activeIds[index];
      if (!order || merchantOrderId == null) return;
      if (order.id !== merchantOrderId) return;

      const prevStatus = lastStatusByIdRef.current.get(merchantOrderId);
      if (prevStatus !== order.status) {
        lastStatusByIdRef.current.set(merchantOrderId, order.status);
        applyOrderStatusToCaches(queryClient, order);
      }

      const becameTerminal = invalidateCachesOnOrderTerminal(queryClient, order);
      if (becameTerminal) {
        onTerminal?.(merchantOrderId);
      }
    });
    // onTerminal intentionally omitted — callers pass inline closures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queries, activeIds, queryClient]);

  const hasActive = queries.some((q) => {
    const status = q.data?.status;
    return !isPollingHaltStatus(status);
  });

  return { hasActive, activeIds };
}
