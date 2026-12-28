"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import {
  paymentLinksApi,
  publicPayApi,
  type PaymentLinkCreate,
  type PublicPayment,
} from "@/lib/services/paymentLinks";

export function useLinks(entityId: string | null) {
  return useQuery({
    queryKey: [QK.paymentLinks, entityId],
    queryFn: () => paymentLinksApi.list(entityId!),
    enabled: Boolean(entityId),
  });
}

export function useLink(entityId: string | null, linkId: string | null) {
  return useQuery({
    queryKey: [QK.paymentLink, entityId, linkId],
    queryFn: () => paymentLinksApi.get(entityId!, linkId!),
    enabled: Boolean(entityId && linkId),
  });
}

export function useCreateLink(entityId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PaymentLinkCreate) => paymentLinksApi.create(entityId!, body),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [QK.paymentLinks, entityId] }),
  });
}

export function useSetLinkStatus(entityId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { linkId: string; status: "active" | "paused" }) =>
      paymentLinksApi.setStatus(entityId!, args.linkId, args.status),
    onSuccess: (_link, args) => {
      void queryClient.invalidateQueries({ queryKey: [QK.paymentLinks, entityId] });
      void queryClient.invalidateQueries({ queryKey: [QK.paymentLink, entityId, args.linkId] });
    },
  });
}

export function usePublicLink(linkId: string) {
  return useQuery({
    queryKey: [QK.publicPaymentLink, linkId],
    queryFn: () => publicPayApi.link(linkId),
    retry: false,
  });
}

const POLL_START_MS = 3_000;
const POLL_MAX_MS = 15_000;

/** Polls a payer's payment with backoff until it is paid, failed or expired. */
export function usePublicPayment(linkId: string, paymentId: string | null) {
  return useQuery({
    queryKey: [QK.publicLinkPayment, linkId, paymentId],
    queryFn: () => publicPayApi.status(linkId, paymentId!),
    enabled: Boolean(paymentId),
    retry: 1,
    refetchInterval: (query) => {
      const data = query.state.data as PublicPayment | undefined;
      if (data && data.status !== "pending") return false;
      return Math.min(POLL_START_MS * 2 ** Math.min(query.state.dataUpdateCount, 3), POLL_MAX_MS);
    },
  });
}

/** Bank details for a started transfer. Status polls omit them on older backends. */
export function usePublicInstructions(linkId: string, paymentId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: [QK.publicLinkInstructions, linkId, paymentId],
    queryFn: () => publicPayApi.instructions(linkId, paymentId!),
    enabled: Boolean(paymentId) && enabled,
    retry: 1,
  });
}

export function useStartPayment(linkId: string) {
  return useMutation({
    mutationFn: (body: {
      method: string;
      payer: { name: string; email?: string; phone?: string; channel?: string };
      country_code?: string;
      amount?: string;
      quote_id?: string;
    }) => publicPayApi.start(linkId, body),
  });
}
