"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import {
  listParams,
  recipientsApi,
  type AccountCheckInput,
  type BlockReason,
  type MethodCreateInput,
  type MethodReplaceInput,
  type MethodUpdateInput,
  type RecipientCreateInput,
  type RecipientFilter,
  type RecipientUpdateInput,
} from "@/lib/services/recipients";
import { unifiedSendsApi } from "@/lib/services/unifiedSends";

/** Everything that shows recipients: this screen's list and detail, and the Send picker. */
function invalidateRecipients(client: QueryClient, recipientId?: string | null) {
  void client.invalidateQueries({ queryKey: [QK.recipients] });
  void client.invalidateQueries({ queryKey: [QK.savedRecipients] });
  if (recipientId) {
    void client.invalidateQueries({ queryKey: [QK.recipient, recipientId] });
    void client.invalidateQueries({ queryKey: [QK.recipientHistory, recipientId] });
  }
}

export function useRecipientList(filter: RecipientFilter, q: string) {
  const params = listParams(filter, q);
  return useQuery({
    queryKey: [QK.recipients, params],
    queryFn: () => recipientsApi.list(params),
    // Keep the rows on screen while a new search loads.
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

/** Full account details: only for users who can send (needs money:write). */
export function useRecipientDetail(recipientId: string | null, enabled = true) {
  return useQuery({
    queryKey: [QK.recipient, recipientId],
    queryFn: () => recipientsApi.get(recipientId!),
    enabled: Boolean(recipientId) && enabled,
    retry: false,
  });
}

export function useRecipientHistory(recipientId: string | null) {
  return useQuery({
    queryKey: [QK.recipientHistory, recipientId],
    queryFn: () => recipientsApi.history(recipientId!),
    enabled: Boolean(recipientId),
    retry: false,
  });
}

export function useRecipientActivity(recipientId: string | null, limit = 5) {
  return useQuery({
    queryKey: [QK.recipientActivity, recipientId, limit],
    queryFn: () => recipientsApi.activity(recipientId!, limit),
    enabled: Boolean(recipientId),
    retry: false,
  });
}

/** Live send destinations (shared with the Send flow's cache) for "how to pay them". */
export function useSendDestinations(enabled = true) {
  return useQuery({
    queryKey: [QK.sendOptions],
    queryFn: unifiedSendsApi.options,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export function useCreateRecipient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: RecipientCreateInput) => recipientsApi.create(body),
    onSuccess: (r) => invalidateRecipients(client, r.id),
  });
}

export function useUpdateRecipient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { recipientId: string; body: RecipientUpdateInput }) =>
      recipientsApi.update(args.recipientId, args.body),
    onSuccess: (_r, args) => invalidateRecipients(client, args.recipientId),
  });
}

export function useDeleteRecipient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (recipientId: string) => recipientsApi.remove(recipientId),
    onSuccess: (_r, recipientId) => invalidateRecipients(client, recipientId),
  });
}

export function useRestoreRecipient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (recipientId: string) => recipientsApi.restore(recipientId),
    onSuccess: (_r, recipientId) => invalidateRecipients(client, recipientId),
  });
}

export function useBlockRecipient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { recipientId: string; reason: BlockReason; note?: string | null }) =>
      recipientsApi.block(args.recipientId, { reason: args.reason, note: args.note || null }),
    onSuccess: (_r, args) => invalidateRecipients(client, args.recipientId),
  });
}

export function useUnblockRecipient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { recipientId: string; mfaCode?: string | null }) =>
      recipientsApi.unblock(args.recipientId, args.mfaCode),
    onSuccess: (_r, args) => invalidateRecipients(client, args.recipientId),
  });
}

export function useAddMethod() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { recipientId: string; body: MethodCreateInput }) =>
      recipientsApi.addMethod(args.recipientId, args.body),
    onSuccess: (_r, args) => invalidateRecipients(client, args.recipientId),
  });
}

export function useUpdateMethod() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { recipientId: string; methodId: string; body: MethodUpdateInput }) =>
      recipientsApi.updateMethod(args.recipientId, args.methodId, args.body),
    onSuccess: (_r, args) => invalidateRecipients(client, args.recipientId),
  });
}

export function useReplaceMethod() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { recipientId: string; methodId: string; body: MethodReplaceInput }) =>
      recipientsApi.replaceMethod(args.recipientId, args.methodId, args.body),
    onSuccess: (_r, args) => invalidateRecipients(client, args.recipientId),
  });
}

export function useRemoveMethod() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { recipientId: string; methodId: string }) =>
      recipientsApi.removeMethod(args.recipientId, args.methodId),
    onSuccess: (_r, args) => invalidateRecipients(client, args.recipientId),
  });
}

/** Format, block list and duplicate check before saving. Saves nothing, invalidates nothing. */
export function useCheckAccount() {
  return useMutation({ mutationFn: (body: AccountCheckInput) => recipientsApi.check(body) });
}

export function useImportRecipients() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { csv: string; dryRun: boolean }) => recipientsApi.importCsv(args.csv, args.dryRun),
    onSuccess: (result) => {
      if (!result.dry_run) invalidateRecipients(client);
    },
  });
}
