"use client";

import { useEffect, useRef } from "react";

/**
 * A direct load of `/dashboard/accounts/<id>` can only be checked once the
 * accounts have loaded. If the account isn't there (closed, mistyped, another
 * business's), call `onMissing` once — the dashboard falls back to the
 * Accounts list. Only the first visit counts: once the user leaves the
 * deep-linked account, or it resolves, this never fires again.
 */
export function useAccountDeepLinkFallback(opts: {
  /** The dashboard started on accountDetail (from the URL). */
  startedOnAccount: boolean;
  onAccountScreen: boolean;
  loading: boolean;
  found: boolean;
  onMissing: () => void;
}): void {
  const pending = useRef(opts.startedOnAccount);
  const onMissing = useRef(opts.onMissing);
  useEffect(() => {
    onMissing.current = opts.onMissing;
  });
  const { onAccountScreen, loading, found } = opts;
  useEffect(() => {
    if (!pending.current) return;
    if (!onAccountScreen) {
      pending.current = false;
      return;
    }
    if (loading) return;
    pending.current = false;
    if (!found) onMissing.current();
  }, [onAccountScreen, loading, found]);
}
