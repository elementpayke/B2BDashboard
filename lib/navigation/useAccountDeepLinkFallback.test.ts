/** @vitest-environment jsdom */

import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useAccountDeepLinkFallback } from "./useAccountDeepLinkFallback";

type Opts = Parameters<typeof useAccountDeepLinkFallback>[0];

function setup(initial: Omit<Opts, "onMissing">) {
  const onMissing = vi.fn();
  const hook = renderHook((p: Omit<Opts, "onMissing">) => useAccountDeepLinkFallback({ ...p, onMissing }), {
    initialProps: initial,
  });
  return { onMissing, rerender: hook.rerender };
}

describe("useAccountDeepLinkFallback", () => {
  it("waits for accounts, then falls back when the linked account doesn't exist", () => {
    const { onMissing, rerender } = setup({ startedOnAccount: true, onAccountScreen: true, loading: true, found: false });
    expect(onMissing).not.toHaveBeenCalled();
    rerender({ startedOnAccount: true, onAccountScreen: true, loading: false, found: false });
    expect(onMissing).toHaveBeenCalledTimes(1);
    rerender({ startedOnAccount: true, onAccountScreen: true, loading: false, found: false });
    expect(onMissing).toHaveBeenCalledTimes(1);
  });

  it("stays on the account once it resolves", () => {
    const { onMissing, rerender } = setup({ startedOnAccount: true, onAccountScreen: true, loading: true, found: false });
    rerender({ startedOnAccount: true, onAccountScreen: true, loading: false, found: true });
    // Later disappearing (closed) shows the in-place "not found" state instead.
    rerender({ startedOnAccount: true, onAccountScreen: true, loading: false, found: false });
    expect(onMissing).not.toHaveBeenCalled();
  });

  it("does nothing for an account opened in-app or after leaving the deep link", () => {
    const a = setup({ startedOnAccount: false, onAccountScreen: true, loading: false, found: false });
    expect(a.onMissing).not.toHaveBeenCalled();
    const b = setup({ startedOnAccount: true, onAccountScreen: true, loading: true, found: false });
    b.rerender({ startedOnAccount: true, onAccountScreen: false, loading: true, found: false });
    b.rerender({ startedOnAccount: true, onAccountScreen: true, loading: false, found: false });
    expect(b.onMissing).not.toHaveBeenCalled();
  });
});
