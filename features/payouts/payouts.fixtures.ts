import type { FinancialAccount } from "@/lib/services/entities";
import type { MixedPayoutBatch } from "@/lib/services/payoutBatches";
import { detectRow, emptyRunRow, type RunRow } from "@/lib/services/payoutRuns";

/** Fixtures for stories and tests only. Never imported by product code. */

export const STELLAR_ADDR = "GAIZK4AKUTPECFCZVLAZ47JDBMAGFXLTA465SWE7O3GXQOZ5C5O26YAW";

export const fixtureAccounts: FinancialAccount[] = [
  {
    id: "17",
    entityId: "pcus_demo",
    assetType: "stablecoin",
    currency: "USDC",
    network: "Stellar",
    status: "active",
    balance: { available: "25000.00", currency: "USDC" },
  },
];

export function fixtureRows(): RunRow[] {
  return [
    emptyRunRow({ recipient_name: "Jane Mukami", destination: "0712345678", country: "KE", network: "M-Pesa", amount: "1500", reference: "PAY-001" }),
    emptyRunRow({ recipient_name: "Ama Mensah", destination: "+23324123456", country: "GH", network: "MTN", amount: "200", reference: "PAY-002" }),
    emptyRunRow({ recipient_name: "Peter Okello", destination: "+256772123456", network: "MTN", amount: "100000", reference: "" }),
    emptyRunRow({ recipient_name: "Kito Logistics", destination: "0x9b44c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8", amount: "250", reference: "PAY-004" }),
    emptyRunRow({ recipient_name: "Alex Guide", destination: STELLAR_ADDR, amount: "5", reference: "PAY-005" }),
  ].map(detectRow);
}

const items: MixedPayoutBatch["items"] = [
  { id: 1, row_index: 1, rail: "stellar", recipient_label: STELLAR_ADDR, recipient_name: "Alex Guide", amount: "5", currency: "USDC", status: "completed", tx_hash: "9f3c1e2a7b6d4c0e8f1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f70" },
  { id: 2, row_index: 2, rail: "mobile_money", recipient_label: "+254712345678", recipient_name: "Jane Mukami", network: "M-Pesa", amount: "1500", currency: "KES", status: "completed" },
  { id: 3, row_index: 3, rail: "mobile_money", recipient_label: "+233241234567", recipient_name: "Ama Mensah", network: "MTN", amount: "200", currency: "GHS", status: "processing" },
  { id: 4, row_index: 4, rail: "mobile_money", recipient_label: "+256772123456", recipient_name: "Peter Okello", network: "MTN", amount: "100000", currency: "UGX", status: "failed", failure_code: "quote_rejected" },
];

export const fixtureRunProcessing: MixedPayoutBatch = {
  batch_id: "128",
  status: "processing",
  total_items: 4,
  stellar_item_count: 1,
  fiat_item_count: 3,
  total_value_usdc: "1845.20",
  created_at: "2026-12-12T09:40:00Z",
  finished_at: null,
  items,
};

export const fixtureRunsList: MixedPayoutBatch[] = [
  fixtureRunProcessing,
  {
    ...fixtureRunProcessing,
    batch_id: "121",
    status: "partially_failed",
    created_at: "2026-12-10T08:15:00Z",
    finished_at: "2026-12-10T08:19:00Z",
    items: items.map((i) => (i.status === "processing" ? { ...i, status: "completed" } : i)),
  },
  {
    ...fixtureRunProcessing,
    batch_id: "117",
    status: "completed",
    created_at: "2026-12-01T07:00:00Z",
    finished_at: "2026-12-01T07:03:00Z",
    items: items.map((i) => ({ ...i, status: "completed", failure_code: null })),
  },
];
