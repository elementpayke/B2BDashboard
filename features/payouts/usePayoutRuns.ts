"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { QK } from "@/lib/api/queryKeys";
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
