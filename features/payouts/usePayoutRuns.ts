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
import { isRunActive as isBatchActive } from "@/lib/services/payoutRuns";
import { isRunActive, newRunIdempotencyKey, sendToManyApi, type Person, type Run } from "@/lib/services/sendToMany";
import type { FundingSource } from "./sources";

const ACTIVE_POLL_MS = 3000;

export function useRuns(source: FundingSource | null) {
  return useQuery({
    queryKey: [QK.payoutRuns, source?.entityId, source?.accountId],
    queryFn: () => sendToManyApi.list(source!.entityId, source!.accountId),
    enabled: Boolean(source),
    refetchInterval: (query) => ((query.state.data ?? []).some(isRunActive) ? ACTIVE_POLL_MS * 2 : false),
  });
}

/** One run. Polls while payouts are still moving; a sync nudges stuck rows. */
export function useRun(source: FundingSource | null, runId: string | null) {
  const syncs = useRef(0);
  return useQuery({
    queryKey: [QK.payoutRun, source?.entityId, source?.accountId, runId],
    queryFn: async (): Promise<Run> => {
      const run = await sendToManyApi.get(source!.entityId, source!.accountId, runId!);
      // Every 5th poll of a live run asks Mboka to mirror settled payouts.
      syncs.current += 1;
      if (isRunActive(run) && syncs.current % 5 === 0) {
        return sendToManyApi.sync(source!.entityId, source!.accountId, runId!);
      }
      return run;
    },
    enabled: Boolean(source && runId),
    refetchInterval: (query) => (query.state.data && isRunActive(query.state.data) ? ACTIVE_POLL_MS : false),
  });
}

/**
 * Preview -> confirm. The idempotency key is made once per payment and kept
 * across retries, so a double click or a retry after a timeout never creates
 * a second payment.
 */
export function useSendToMany(source: FundingSource | null) {
  const queryClient = useQueryClient();
  const key = useRef(newRunIdempotencyKey());

  const preview = useMutation({
    mutationFn: (args: { label: string; people: Person[] }) =>
      sendToManyApi.preview({
        entityId: source!.entityId,
        accountId: source!.accountId,
        label: args.label,
        people: args.people,
        idempotencyKey: key.current,
      }),
  });

  const confirm = useMutation({
    mutationFn: (previewToken: string) => sendToManyApi.confirm(source!.entityId, source!.accountId, previewToken),
    onSuccess: (run) => {
      queryClient.setQueryData([QK.payoutRun, source?.entityId, source?.accountId, run.id], run);
      void queryClient.invalidateQueries({ queryKey: [QK.payoutRuns] });
      void queryClient.invalidateQueries({ queryKey: [QK.dashboardBootstrap] });
    },
  });

  return {
    preview,
    confirm,
    /** Start a fresh payment (new idempotency key). */
    reset() {
      key.current = newRunIdempotencyKey();
      preview.reset();
      confirm.reset();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Payout runs (PAYOUT_RUNS_ENABLED): hooks for RunBuilder / RunsList. */
/* Superseded by send to many above; kept so that code still compiles. */
/* ------------------------------------------------------------------ */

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
      if (cached && isBatchActive(cached)) {
        return payoutBatchesApi.syncBatch(account.entityId, account.id, batchId);
      }
      return payoutBatchesApi.getBatch(account.entityId, account.id, batchId);
    },
    enabled: Boolean(account && batchId),
    refetchInterval: (q) => {
      const data = q.state.data;
      if (!data || !isBatchActive(data)) return false;
      return runPollIntervalMs(Date.now() - (startedAt.current ?? Date.now()));
    },
  });

  const active = query.data ? isBatchActive(query.data) : true;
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
