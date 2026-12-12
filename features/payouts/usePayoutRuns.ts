"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { QK } from "@/lib/api/queryKeys";
import type { FinancialAccount } from "@/lib/services/entities";
import {
  newBulkPayoutIdempotencyKey,
  payoutBatchesApi,
  withTransientRetry,
  type MixedPayoutBatch,
  type MixedPayoutPreview,
  type MixedPayoutRow,
} from "@/lib/services/payoutBatches";
import { isRunActive } from "@/lib/services/payoutRuns";

/** Past runs for one source account, newest first. */
export function usePayoutRuns(account: FinancialAccount | null) {
  return useQuery({
    queryKey: [QK.payoutRuns, account?.entityId ?? "", account?.id ?? ""],
    queryFn: async () => {
      if (!account) return [];
      const list = await payoutBatchesApi.listBatches(account.entityId, account.id, 50);
      return [...list].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    },
    enabled: Boolean(account),
    staleTime: 15_000,
  });
}

/** Poll schedule while a run is moving: 3s for the first minute, then 10s, then 30s. */
export function runPollIntervalMs(elapsedMs: number): number {
  if (elapsedMs < 60_000) return 3_000;
  if (elapsedMs < 10 * 60_000) return 10_000;
  return 30_000;
}

/**
 * One run, kept fresh while it is processing. Each poll calls `sync`, which
 * pulls the latest item statuses from the rails; polling stops once every
 * row is final and the run list is refreshed.
 */
export function usePayoutRun(account: FinancialAccount | null, batchId: string | null) {
  const queryClient = useQueryClient();
  const startedAt = useRef<number | null>(null);
  const query = useQuery({
    queryKey: [QK.payoutRun, account?.id ?? "", batchId ?? ""],
    queryFn: async (): Promise<MixedPayoutBatch> => {
      if (!account || !batchId) throw new Error("Choose a run.");
      startedAt.current ??= Date.now();
      const cached = queryClient.getQueryData<MixedPayoutBatch>([QK.payoutRun, account.id, batchId]);
      if (cached && isRunActive(cached)) {
        return payoutBatchesApi.syncBatch(account.entityId, account.id, batchId);
      }
      return payoutBatchesApi.getBatch(account.entityId, account.id, batchId);
    },
    enabled: Boolean(account && batchId),
    refetchInterval: (q) => {
      const data = q.state.data;
      if (!data || !isRunActive(data)) return false;
      return runPollIntervalMs(Date.now() - (startedAt.current ?? Date.now()));
    },
  });

  const active = query.data ? isRunActive(query.data) : true;
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active) {
      void queryClient.invalidateQueries({ queryKey: [QK.payoutRuns] });
      void queryClient.invalidateQueries({ queryKey: [QK.dashboardBootstrap] });
    }
    wasActive.current = active;
  }, [active, queryClient]);

  return query;
}

/**
 * Preview then confirm. The idempotency key is made once per review and
 * reused on retry, so a timed-out confirm never sends the run twice.
 */
export function useSubmitRun(account: FinancialAccount | null) {
  const queryClient = useQueryClient();
  const keyRef = useRef<string | null>(null);

  const preview = useMutation({
    mutationFn: async (rows: MixedPayoutRow[]): Promise<MixedPayoutPreview> => {
      if (!account) throw new Error("Choose the balance to pay from.");
      keyRef.current = keyRef.current ?? newBulkPayoutIdempotencyKey();
      return withTransientRetry(() =>
        payoutBatchesApi.preview(account.entityId, account.id, rows, { idempotencyKey: keyRef.current ?? undefined }),
      );
    },
  });

  const confirm = useMutation({
    mutationFn: async (previewToken: string): Promise<MixedPayoutBatch> => {
      if (!account) throw new Error("Choose the balance to pay from.");
      return withTransientRetry(() => payoutBatchesApi.confirm(account.entityId, account.id, previewToken));
    },
    onSuccess: (batch) => {
      keyRef.current = null;
      if (account) queryClient.setQueryData([QK.payoutRun, account.id, batch.batch_id], batch);
      void queryClient.invalidateQueries({ queryKey: [QK.payoutRuns] });
      void queryClient.invalidateQueries({ queryKey: [QK.dashboardBootstrap] });
    },
  });

  /** Start a fresh intent (rows changed after review). */
  const resetIntent = () => {
    keyRef.current = null;
    preview.reset();
    confirm.reset();
  };

  return { preview, confirm, resetIntent };
}
