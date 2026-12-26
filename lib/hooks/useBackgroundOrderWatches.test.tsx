/** @vitest-environment jsdom */

import React, { type ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useBackgroundOrderWatches } from "./useBackgroundOrderWatches";
import { ordersApi, type Order } from "@/lib/services/orders";
import { QK } from "@/lib/api/queryKeys";
import { resetOrderSettlementTrackingForTests } from "@/lib/hooks/orderStatusSideEffects";

vi.mock("@/lib/services/orders", async () => {
  const actual = await vi.importActual<typeof import("@/lib/services/orders")>(
    "@/lib/services/orders",
  );
  return {
    ...actual,
    ordersApi: {
      ...actual.ordersApi,
      get: vi.fn(),
    },
  };
});

const getMock = vi.mocked(ordersApi.get);

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 113,
    aggregator_order_id: "EP-BANK-5127",
    external_order_id: null,
    quote_id: "ep_bank_5127",
    provider: "ops_assisted_bank",
    order_type: "OffRamp",
    status: "processing",
    provider_status: null,
    amount_fiat: "20000.50",
    currency_code: "KES",
    amount_crypto: "153.85",
    crypto_currency: "USDC",
    crypto_network: "STELLAR",
    exchange_rate: "130",
    psp_transaction_id: null,
    checkout_url: null,
    wallet_address: "G…",
    client_metadata: null,
    created_at: "2026-12-05T16:14:53Z",
    updated_at: "2026-12-05T16:14:53Z",
    ...overrides,
  };
}

function wrapperFor(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useBackgroundOrderWatches", () => {
  beforeEach(() => {
    getMock.mockReset();
    resetOrderSettlementTrackingForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ignores unsafe ids and does not call the API for them (security)", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderHook(() => useBackgroundOrderWatches([-1, 0, Number.NaN] as number[]), {
      wrapper: wrapperFor(client),
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(getMock).not.toHaveBeenCalled();
  });

  it("keeps hasActive true while processing and notifies on terminal (UX/reliability)", async () => {
    getMock.mockResolvedValueOnce(order({ status: "processing" }));
    const onTerminal = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { result, rerender } = renderHook(
      ({ ids }: { ids: number[] }) => useBackgroundOrderWatches(ids, { onTerminal }),
      { wrapper: wrapperFor(client), initialProps: { ids: [113] } },
    );

    await waitFor(() => expect(getMock).toHaveBeenCalledWith(113));
    await waitFor(() => expect(result.current.hasActive).toBe(true));

    getMock.mockResolvedValueOnce(
      order({ status: "completed", psp_transaction_id: "UL5OK5EPW6" }),
    );
    // Force a refetch the way a poll tick would.
    await act(async () => {
      await client.refetchQueries({ queryKey: [QK.orderStatus, 113] });
    });

    await waitFor(() => expect(onTerminal).toHaveBeenCalledWith(113));
    rerender({ ids: [] });
    expect(result.current.activeIds).toEqual([]);
  });
});
