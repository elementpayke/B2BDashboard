/**
 * Storybook-only stand-in for Mboka's payment-link endpoints (business
 * `/api/mboka/v1/entities/{id}/payment-links` and the public `/api/pay/...`
 * BFF), mirroring docs/api-contract.md (Payment links). Never imported by app
 * code.
 */

type Row = Record<string, unknown>;

export type FakeLinkOptions = {
  /** Business list call fails. */
  failList?: boolean;
  /** Start with no links. */
  empty?: boolean;
  /** Public link overrides (status, currency, methods…). */
  publicLink?: Row;
  /** Public link call fails with this message. */
  publicError?: string;
  /** Status the payer's payment reports. */
  paymentStatus?: "pending" | "paid" | "failed" | "expired";
  paymentMethod?: "open_banking" | "interac" | "mpesa" | "momo" | "bank_transfer" | "crypto" | "momo_collect";
  /** Why a failed payment failed (cancelled, declined, insufficient_funds, wrong_pin, timed_out). */
  failureReason?: string;
};

const INSTRUCTIONS = {
  reference: "MBK7QK2X9P4A",
  amount: "140.00",
  currency: "CAD",
  fields: [
    { label: "Amount", value: "140.00 CAD" },
    { label: "Reference", value: "MBK7QK2X9P4A" },
    { label: "Account name", value: "Kilimo Exports Ltd" },
    { label: "Institution number", value: "004" },
    { label: "Transit number", value: "10202" },
    { label: "Account number", value: "5216843" },
  ],
};

const CURRENCY_BY_ACCOUNT: [string, string][] = [
  ["cad", "CAD"], ["gbp", "GBP"], ["kes", "KES"], ["usdc", "USDC"], ["usd", "USD"],
];

const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ status: "success", message: "ok", data }), { status, headers: { "Content-Type": "application/json" } });
const fail = (message: string, status = 400) =>
  new Response(JSON.stringify({ status: "error", message, data: null }), { status, headers: { "Content-Type": "application/json" } });

const BASE = "https://app.mboka.co/pay/";

function seed(): Row[] {
  return [
    {
      id: "pl_Q7mJx2bVt9KdLr4WzA1sYp3",
      url: `${BASE}pl_Q7mJx2bVt9KdLr4WzA1sYp3`,
      title: "Invoice INV-0042",
      description: "Shipment of 40 cartons",
      amount: "1250.00",
      currency: "EUR",
      kind: "one_time",
      status: "paid",
      methods: ["open_banking"],
      account_id: "acct_eur",
      paid_count: 1,
      paid_total: "1250.00",
      created_at: "2026-12-18T09:12:00Z",
    },
    {
      id: "pl_H2nKc8pXw5TfGq1VbM7eRz0",
      url: `${BASE}pl_H2nKc8pXw5TfGq1VbM7eRz0`,
      title: "Workshop seat",
      description: null,
      amount: "150.00",
      currency: "GBP",
      kind: "reusable",
      status: "active",
      methods: ["open_banking"],
      account_id: "acct_gbp",
      paid_count: 7,
      paid_total: "1050.00",
      created_at: "2026-12-12T14:30:00Z",
    },
    {
      id: "pl_Z9yTr3LmQ6WpXs8KdN2cVb4",
      url: `${BASE}pl_Z9yTr3LmQ6WpXs8KdN2cVb4`,
      title: "Monthly retainer",
      description: null,
      amount: "2400.00",
      currency: "CAD",
      kind: "one_time",
      status: "paused",
      methods: ["interac"],
      account_id: "acct_cad",
      paid_count: 0,
      paid_total: "0.00",
      created_at: "2026-12-02T08:00:00Z",
    },
  ];
}

export function installFakePaymentLinks(opts: FakeLinkOptions = {}): () => void {
  const links = opts.empty ? [] : seed();
  const original = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0]!;
    const method = (init?.method || "GET").toUpperCase();
    const body = init?.body ? (JSON.parse(String(init.body)) as Row) : {};

    if (path.startsWith("/api/pay/")) {
      await new Promise((r) => setTimeout(r, 350));
      if (opts.publicError) return fail(opts.publicError, 404);
      const [, , , , payments, paymentId] = path.split("/");
      if (!payments) {
        return ok({
          id: "pl_H2nKc8pXw5TfGq1VbM7eRz0",
          business_name: "Kilimo Exports Ltd",
          title: "Invoice INV-0042",
          description: "Shipment of 40 cartons, delivered 16 Dec",
          amount: "1250.00",
          currency: "EUR",
          status: "active",
          methods: ["open_banking"],
          ...opts.publicLink,
        });
      }
      if (payments === "collect") {
        if (paymentId === "networks") {
          const nigeria = url.includes("country_code=NG");
          if (url.includes("method=bank_collect")) {
            return ok({
              country_code: nigeria ? "NG" : "UG",
              currency: nigeria ? "NGN" : "UGX",
              networks: nigeria ? [{ id: "bank_gt", name: "GTBank" }, { id: "bank_zenith", name: "Zenith Bank" }] : [{ id: "bank_stanbic", name: "Stanbic Bank" }],
              needs_additional_id: nigeria ? "bvn" : null,
            });
          }
          return ok({
            country_code: nigeria ? "NG" : "UG",
            currency: nigeria ? "NGN" : "UGX",
            networks: nigeria
              ? [{ id: "net_opay", name: "OPay", min_amount: "500.00", max_amount: null }]
              : [
                  { id: "net_mtn", name: "MTN Mobile Money", min_amount: "500.00", max_amount: null },
                  { id: "net_airtel", name: "Airtel Money", min_amount: "500.00", max_amount: null },
                ],
            needs_additional_id: nigeria ? "bvn" : null,
          });
        }
        return ok(
          {
            quote_id: "plq_storycollect000000000000",
            pay_currency: "UGX",
            pay_amount: "1868500.00",
            receive_amount: "500.00",
            receive_currency: "USDT",
            method: "momo_collect",
            rate: "3700",
            expires_at: new Date(Date.now() + 4 * 60_000).toISOString(),
          },
          201,
        );
      }
      if (payments === "estimate") {
        // Storybook rates, close enough to read like the real thing.
        const rates: Record<string, number> = { KES: 95.86, USD: 0.73, UGX: 3700, NGN: 1540, XOF: 600, ZAR: 18.2 };
        const rate = rates[String(body.pay_currency)] ?? 1;
        const collect = String(body.method).endsWith("_collect");
        const link = { amount: "1250.00", ...opts.publicLink } as Row;
        const typed = Number(body.amount ?? link.amount);
        if (link.amount_mode === "open" && !(typed > 0)) return new Response(JSON.stringify({ status: "error", message: "Enter an amount like 25.00.", data: { field: "amount" } }), { status: 400 });
        // Like the backend: what the business gets is settled to the cent first, then priced.
        const receive = link.amount_mode === "open" ? (body.side === "pay" ? Math.floor((typed / rate) * 100) / 100 : typed) : Number(link.amount);
        return ok({
          pay_amount: (receive * rate).toFixed(2),
          pay_currency: body.pay_currency,
          receive_amount: receive.toFixed(2),
          receive_currency: link.currency ?? "EUR",
          rate: String(rate),
          fee: collect ? null : "0.00",
          exact: false,
        });
      }
      if (payments === "quotes") {
        const rates: Record<string, number> = { KES: 95.86, USD: 0.73 };
        const rate = rates[String(body.pay_currency)] ?? 1;
        const link = { amount: "1250.00", ...opts.publicLink } as Row;
        const receive = Number(body.amount ?? link.amount);
        return ok(
          {
            quote_id: "plq_story000000000000000000",
            pay_currency: body.pay_currency,
            pay_amount: (receive * rate).toFixed(2),
            receive_amount: receive.toFixed(2),
            receive_currency: link.currency ?? "EUR",
            method: body.method,
            rate: String(rate),
            expires_at: new Date(Date.now() + 4 * 60_000).toISOString(),
          },
          201,
        );
      }
      if (method === "POST") {
        const m = String(body.method);
        const next = m === "interac" ? "interac_email" : m === "mpesa" || m === "momo" || m === "momo_collect" ? "ussd" : m === "bank_transfer" || m === "bank_collect" ? "instructions" : "none";
        return ok(
          { id: "plp_story000000000000000000", method: m, status: "pending", next, ...(m === "bank_transfer" || m === "bank_collect" ? { instructions: INSTRUCTIONS } : {}) },
          201,
        );
      }
      const paymentMethod = opts.paymentMethod ?? "open_banking";
      const status = opts.paymentStatus ?? "pending";
      return ok({
        id: paymentId,
        method: paymentMethod,
        status,
        next: "none",
        ...(paymentMethod === "bank_transfer" && status === "pending" ? { instructions: INSTRUCTIONS } : {}),
        ...(status === "failed" && opts.failureReason ? { failure_reason: opts.failureReason } : {}),
      });
    }

    if (!path.startsWith("/api/mboka/")) return original(input, init);
    await new Promise((r) => setTimeout(r, 450));
    const m = /\/v1\/entities\/[^/]+\/payment-links(?:\/([^/]+))?$/.exec(path.slice("/api/mboka".length));
    if (!m) return fail(`Not faked in Storybook: ${method} ${path}`, 404);
    if (!m[1]) {
      if (method === "POST") {
        const id = `pl_story${Math.random().toString(36).slice(2, 18).padEnd(16, "0")}`;
        const account = String(body.account_id);
        const currency = CURRENCY_BY_ACCOUNT.find(([key]) => account.includes(key))?.[1] ?? "EUR";
        const link = {
          id,
          url: `${BASE}${id}`,
          title: body.title,
          description: body.description ?? null,
          amount: body.amount ?? "0.00",
          amount_mode: body.amount_mode ?? "fixed",
          min_amount: body.min_amount ?? null,
          max_amount: body.max_amount ?? null,
          expires_at: body.expires_at ?? null,
          allow_cross_currency: body.allow_cross_currency === true,
          pay_methods: body.pay_methods ?? {},
          currency,
          kind: body.kind,
          status: "active",
          methods: Array.isArray(body.methods) && body.methods.length ? body.methods : [currency === "CAD" ? "interac" : "open_banking"],
          account_id: body.account_id,
          paid_count: 0,
          paid_total: "0.00",
          created_at: new Date().toISOString(),
        };
        links.unshift(link);
        return ok(link, 201);
      }
      if (opts.failList) return fail("Couldn’t load payment links. Try again.", 503);
      return ok({ payment_links: links });
    }
    const link = links.find((l) => l.id === m[1]);
    if (!link) return fail("Payment link not found.", 404);
    if (method === "PATCH") {
      link.status = body.status;
      return ok(link);
    }
    const paid = Number(link.paid_count);
    return ok({
      ...link,
      payments: Array.from({ length: Math.min(paid, 4) }, (_, i) => ({
        id: `plp_story${String(i).padStart(20, "0")}`,
        method: (link.methods as string[])[0],
        status: "paid",
        amount: link.amount,
        currency: link.currency,
        payer_name: ["Anna Schmidt", "Tom Baker", "Léa Martin", "Sam Okafor"][i],
        payer_email: null,
        created_at: "2026-12-19T11:20:00Z",
      })),
    });
  };
  return () => {
    window.fetch = original;
  };
}
