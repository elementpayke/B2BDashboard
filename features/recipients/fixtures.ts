/**
 * Fixtures for Recipients tests and stories. Shapes follow Mboka's
 * `/v1/recipients` responses (lib/api/generated/mboka.ts). Never imported by
 * app code.
 */
import type { Recipient, RecipientDetail, RecipientEvent, RecipientPayment, RecipientRoute } from "@/lib/services/recipients";
import type { SendDestination, SendOptions } from "@/lib/services/unifiedSends";

const field = { type: "account_number", label: "Account number", pattern: null };

function dest(d: Partial<SendDestination> & Pick<SendDestination, "id" | "method" | "currency" | "name">): SendDestination {
  return {
    country: null,
    network: null,
    logo_url: null,
    account_field: field,
    limits: null,
    status: "live",
    source_account_ids: null,
    required_fields: null,
    ...d,
  };
}

export const DESTINATIONS: SendDestination[] = [
  dest({ id: "dst_ke_bank_kcb", method: "bank", country: "KE", currency: "KES", name: "KCB Bank" }),
  dest({ id: "dst_ke_bank_equity", method: "bank", country: "KE", currency: "KES", name: "Equity Bank" }),
  dest({
    id: "dst_ke_mobile_money_m_pesa",
    method: "mobile_money",
    country: "KE",
    currency: "KES",
    name: "M-PESA",
    account_field: { type: "phone", label: "M-PESA phone number", pattern: null },
  }),
  dest({ id: "dst_gh_mobile_money_mtn", method: "mobile_money", country: "GH", currency: "GHS", name: "MTN MoMo" }),
  dest({
    id: "dst_us_bank_ach",
    method: "bank",
    country: "US",
    currency: "USD",
    name: "ACH",
    required_fields: ["routing_number", "account_number", "account_type", "account_holder_name"],
  }),
  dest({
    id: "dst_gb_bank_fps",
    method: "bank",
    country: "GB",
    currency: "GBP",
    name: "Faster Payments",
    required_fields: ["sort_code", "account_number", "account_holder_name"],
  }),
  dest({
    id: "dst_cn_bank_wire",
    method: "bank",
    country: "CN",
    currency: "CNY",
    name: "Bank transfer",
    required_fields: ["swift_bic", "account_number", "identification_number", "account_holder_name"],
  }),
  dest({ id: "dst_ng_bank_gtb", method: "bank", country: "NG", currency: "NGN", name: "GTBank", status: "coming_soon" }),
  dest({ id: "dst_usdt_polygon", method: "stablecoin", currency: "USDT", network: "polygon", name: "USDT · Polygon" }),
  dest({ id: "dst_usdc_base", method: "stablecoin", currency: "USDC", network: "base", name: "USDC · Base" }),
];

export const SEND_OPTIONS: SendOptions = { methods: [], sources: [], destinations: DESTINATIONS };

function route(r: Partial<RecipientRoute> & Pick<RecipientRoute, "route_id" | "destination_id" | "account_masked">): RecipientRoute {
  return {
    last_sent: null,
    method_type: "bank",
    country_code: null,
    currency: null,
    label: null,
    holder_name: null,
    name_check: "unavailable",
    is_default: false,
    created_at: "2026-11-01T10:00:00Z",
    ...r,
  };
}

function recipient(r: Partial<Recipient> & Pick<Recipient, "id" | "name">): Recipient {
  return {
    routes: [],
    send_count: 0,
    type: "individual",
    nickname: null,
    email: null,
    phone: null,
    country_code: null,
    notes: null,
    status: "active",
    block: null,
    source: "send",
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    ...r,
  };
}

export const JANE = recipient({
  id: "rcp_jane",
  name: "Jane Wanjiku",
  nickname: "Driver",
  email: "jane.w@example.com",
  phone: "+254712345678",
  country_code: "KE",
  send_count: 3,
  routes: [
    route({
      route_id: "rte_jane_mpesa",
      destination_id: "dst_ke_mobile_money_m_pesa",
      account_masked: "+254 7•• ••• 678",
      method_type: "mobile_money",
      country_code: "KE",
      currency: "KES",
      label: "Personal",
      is_default: true,
      last_sent: { amount: { value: "12000.00", currency: "KES" }, at: "2026-12-28T09:00:00Z" },
    }),
    route({
      route_id: "rte_jane_kcb",
      destination_id: "dst_ke_bank_kcb",
      account_masked: "•••• 4417",
      country_code: "KE",
      currency: "KES",
      label: "Salary account",
      last_sent: { amount: { value: "45000.00", currency: "KES" }, at: "2026-11-30T09:00:00Z" },
    }),
  ],
});

/** What GET /v1/recipients/{id} returns for Jane: full accounts, for people who can send. */
export const JANE_DETAIL: RecipientDetail = {
  ...JANE,
  routes: [
    { ...JANE.routes[0], account: "+254712345678", details: {} },
    { ...JANE.routes[1], account: "1100224417", details: { bank_code: "01", swift_bic: "KCBLKENX" } },
  ],
};

export const ACME = recipient({
  id: "rcp_acme",
  name: "Acme Logistics Ltd",
  type: "business",
  email: "accounts@acme-logistics.example",
  source: "manual",
  send_count: 1,
  routes: [
    route({
      route_id: "rte_acme_ach",
      destination_id: "dst_us_bank_ach",
      account_masked: "•••• 5520",
      country_code: "US",
      currency: "USD",
      is_default: true,
      holder_name: "ACME LOGISTICS LIMITED",
      name_check: "match",
      last_sent: { amount: { value: "2400.00", currency: "USD" }, at: "2026-12-22T09:00:00Z" },
    }),
    route({
      route_id: "rte_acme_usdt",
      destination_id: "dst_usdt_polygon",
      account_masked: "0x8f3a…c21e",
      method_type: "crypto",
      currency: "USDT",
      label: "Treasury wallet",
    }),
  ],
});

export const PETER = recipient({
  id: "rcp_peter",
  name: "Peter Otieno",
  status: "blocked",
  block: { reason: "suspected_fraud", note: "Asked us to change account by SMS", at: "2026-10-09T09:00:00Z", by_user_id: 7 },
  routes: [
    route({
      route_id: "rte_peter_mpesa",
      destination_id: "dst_ke_mobile_money_m_pesa",
      account_masked: "+254 7•• ••• 201",
      method_type: "mobile_money",
      country_code: "KE",
      currency: "KES",
      is_default: true,
    }),
  ],
});

/** A contact saved with no way to pay yet. */
export const KOFI = recipient({ id: "rcp_kofi", name: "Kofi Mensah", phone: "+233245550192", source: "manual" });

export const ACTIVE = [JANE, ACME, KOFI];

export const HISTORY: RecipientEvent[] = [
  { action: "method_added", route_id: "rte_jane_kcb", actor_name: "Joe T", changes: { account: "•••• 4417" }, at: "2026-11-30T09:00:00Z" },
  { action: "updated", actor_name: "Joe T", changes: { name: { from: "Jane W", to: "Jane Wanjiku" } }, at: "2026-11-02T09:00:00Z" },
  { action: "created", actor_name: "Mary K", changes: { source: "send" }, at: "2026-11-01T09:00:00Z" },
];

export const ACTIVITY: RecipientPayment[] = [
  {
    send_id: "snd_1",
    status: "completed",
    amount: { value: "12000.00", currency: "KES" },
    destination_name: "M-PESA",
    account_masked: "+254 7•• ••• 678",
    route_id: "rte_jane_mpesa",
    at: "2026-12-28T09:00:00Z",
  },
  {
    send_id: "snd_2",
    status: "completed",
    amount: { value: "45000.00", currency: "KES" },
    destination_name: "KCB Bank",
    account_masked: "•••• 4417",
    route_id: "rte_jane_kcb",
    at: "2026-11-30T09:00:00Z",
  },
];
