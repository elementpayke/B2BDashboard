import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiClient", () => ({
  apiEnvelope: vi.fn(),
}));

import { apiEnvelope } from "@/lib/apiClient";
import {
  createSavedRecipient,
  listSavedRecipients,
  revealSavedRecipient,
  savedRecipientsFromApi,
  shapeFromDestinationId,
} from "./savedRecipientsApi";
import type { SendOptions } from "@/lib/services/unifiedSends";

const envelope = vi.mocked(apiEnvelope);

// Obvious fakes only — no real names, phones or accounts.
const RECIPIENTS = [
  {
    id: "rcp_test1",
    name: "Test Payee One",
    send_count: 3,
    routes: [
      {
        route_id: "rte_mpesa",
        destination_id: "dst_ke_mobile_money_m_pesa",
        account_masked: "•••• 0000",
        last_sent: { amount: { value: "500.00", currency: "KES" }, at: "2026-12-01T10:00:00Z" },
      },
      {
        route_id: "rte_bank",
        destination_id: "dst_ke_bank_test",
        account_masked: "•••• 1111",
        last_sent: null,
      },
    ],
  },
  {
    id: "rcp_test2",
    name: "Test Payee Two",
    send_count: 0,
    routes: [
      { route_id: "rte_wallet", destination_id: "dst_usdt_polygon", account_masked: "•••• abcd", last_sent: null },
      { route_id: "rte_interac", destination_id: "dst_ca_interac_email", account_masked: "t•••@example.test", last_sent: null },
    ],
  },
];

const OPTIONS = {
  destinations: [
    { id: "dst_ke_mobile_money_m_pesa", method: "mobile_money", country: "KE", currency: "KES", name: "M-PESA", status: "live" },
    { id: "dst_ke_bank_test", method: "bank", country: "KE", currency: "KES", name: "Test Bank", status: "live" },
    { id: "dst_usdt_polygon", method: "stablecoin", country: null, currency: "USDT", network: "polygon", name: "USDT · Polygon", status: "live" },
    { id: "dst_ca_interac_email", method: "interac", country: "CA", currency: "CAD", name: "Interac", status: "live" },
  ],
} as unknown as SendOptions;

beforeEach(() => {
  envelope.mockReset();
});

describe("savedRecipientsFromApi", () => {
  it("makes one Pay again row per route, named by the send destination", () => {
    const rows = savedRecipientsFromApi(RECIPIENTS as never, OPTIONS);
    expect(rows.map((r) => r.id)).toEqual(["rte_mpesa", "rte_bank", "rte_wallet"]);
    expect(rows[0]).toEqual({
      id: "rte_mpesa",
      recipientId: "rcp_test1",
      routeId: "rte_mpesa",
      destinationId: "dst_ke_mobile_money_m_pesa",
      label: "Test Payee One",
      accountNumber: "•••• 0000",
      railType: "mobile",
      countryCode: "KE",
      currency: "KES",
      provider: "M-PESA",
      network: null,
      createdAt: "2026-12-01T10:00:00Z",
      updatedAt: "2026-12-01T10:00:00Z",
    });
    expect(rows[1]).toMatchObject({ railType: "bank", provider: "Test Bank", countryCode: "KE" });
    expect(rows[2]).toMatchObject({
      railType: "crypto",
      currency: "USDT",
      network: "polygon",
      provider: null,
      countryCode: null,
    });
  });

  it("falls back to the destination id when send options are missing", () => {
    const rows = savedRecipientsFromApi(RECIPIENTS as never, null);
    expect(rows.map((r) => [r.railType, r.countryCode, r.currency, r.network])).toEqual([
      ["mobile", "KE", null, null],
      ["bank", "KE", null, null],
      ["crypto", null, "USDT", "polygon"],
    ]);
    expect(shapeFromDestinationId("dst_internal")).toBeNull();
    expect(shapeFromDestinationId("dst_ca_interac_email")).toBeNull();
    expect(shapeFromDestinationId("dst_intl_bank_swift_usd")).toMatchObject({ railType: "bank", countryCode: null });
    expect(shapeFromDestinationId("kcb")).toBeNull();
  });
});

describe("listSavedRecipients", () => {
  it("reads Mboka /v1/recipients through the authenticated client", async () => {
    envelope.mockResolvedValueOnce({ recipients: RECIPIENTS });
    const rows = await listSavedRecipients(async () => OPTIONS);
    expect(envelope).toHaveBeenCalledWith("GET", "/v1/recipients", undefined, undefined);
    expect(rows).toHaveLength(3);
    expect(rows[0].provider).toBe("M-PESA");
  });

  it("still lists when the send options fail to load", async () => {
    envelope.mockResolvedValueOnce({ recipients: RECIPIENTS });
    const rows = await listSavedRecipients(() => Promise.reject(new Error("down")));
    expect(rows.map((r) => r.railType)).toEqual(["mobile", "bank", "crypto"]);
  });

  it("surfaces an API failure instead of showing an empty list", async () => {
    envelope.mockRejectedValueOnce(new Error("Session expired"));
    await expect(listSavedRecipients()).rejects.toThrow("Session expired");
  });
});

describe("revealSavedRecipient", () => {
  it("fills the full account and saveable details for the picked route", async () => {
    const [row] = savedRecipientsFromApi(RECIPIENTS as never, OPTIONS);
    envelope.mockResolvedValueOnce({
      id: "rcp_test1",
      name: "Test Payee One",
      send_count: 3,
      routes: [
        { route_id: "rte_mpesa", destination_id: row.destinationId, account_masked: "•••• 0000", account: "+254700000000", details: {} },
        { route_id: "rte_bank", destination_id: "dst_ke_bank_test", account_masked: "•••• 1111", account: "0000001111", details: { bank_code: "00", identification_number: "X" } },
      ],
    });
    const full = await revealSavedRecipient(row);
    expect(envelope).toHaveBeenCalledWith("GET", "/v1/recipients/rcp_test1", undefined, undefined);
    expect(full).toMatchObject({ id: "rte_mpesa", accountNumber: "+254700000000", provider: "M-PESA" });
    expect(full.details).toBeUndefined();

    const bankRow = savedRecipientsFromApi(RECIPIENTS as never, OPTIONS)[1];
    envelope.mockResolvedValueOnce({
      id: "rcp_test1",
      name: "Test Payee One",
      send_count: 3,
      routes: [
        { route_id: "rte_bank", destination_id: "dst_ke_bank_test", account_masked: "•••• 1111", account: "0000001111", details: { bank_code: "00", identification_number: "X" } },
      ],
    });
    const bank = await revealSavedRecipient(bankRow);
    expect(bank.accountNumber).toBe("0000001111");
    expect(bank.details).toEqual({ bank_code: "00" });
  });

  it("fails clearly when the route is gone", async () => {
    const [row] = savedRecipientsFromApi(RECIPIENTS as never, OPTIONS);
    envelope.mockResolvedValueOnce({ id: "rcp_test1", name: "Test Payee One", send_count: 0, routes: [] });
    await expect(revealSavedRecipient(row)).rejects.toThrow(/no longer available/);
  });
});

describe("createSavedRecipient", () => {
  it("posts name, destination and account, keeping only saveable details", async () => {
    envelope.mockResolvedValueOnce(RECIPIENTS[0]);
    const rows = await createSavedRecipient({
      name: "  Test Payee One ",
      account: " +254700000000 ",
      destinationId: "dst_ke_mobile_money_m_pesa",
      recipientId: "rcp_test1",
      details: { bank_code: "00", identification_number: "X", swift_bic: " " },
    });
    expect(envelope).toHaveBeenCalledWith(
      "POST",
      "/v1/recipients",
      {
        name: "Test Payee One",
        account: "+254700000000",
        destination_id: "dst_ke_mobile_money_m_pesa",
        recipient_id: "rcp_test1",
        details: { bank_code: "00" },
        on_duplicate: "allow",
      },
      undefined,
    );
    expect(rows.map((r) => r.id)).toEqual(["rte_mpesa", "rte_bank"]);
  });

  it("omits recipient_id and details when there are none", async () => {
    envelope.mockResolvedValueOnce(RECIPIENTS[1]);
    await createSavedRecipient({ name: "Test Payee Two", account: "0xabc", destinationId: "dst_usdt_polygon" });
    expect(envelope.mock.calls[0][2]).toEqual({
      name: "Test Payee Two",
      account: "0xabc",
      destination_id: "dst_usdt_polygon",
      on_duplicate: "allow",
    });
  });
});
