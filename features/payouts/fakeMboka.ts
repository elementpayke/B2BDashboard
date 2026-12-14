/**
 * Storybook-only stand-in for Mboka's payout-batch endpoints, so the whole
 * send-to-many flow can be clicked through without a backend. It mirrors the
 * response shapes in docs/api-contract.md (Payouts) and settles rows over a
 * few seconds. Never imported by app code.
 */

type Row = Record<string, unknown>;
type FakeItem = {
  id: number;
  row_index: number;
  rail: string;
  recipient_label: string;
  recipient_name: string | null;
  amount: string;
  currency: string;
  country_code: string | null;
  reference: string | null;
  status: string;
  failure_code: string | null;
  last_error: string | null;
  debit_amount: string;
  debit_currency: string;
  rate: string | null;
  receipt_no: string;
  completed_at: string | null;
  tx_hash: string | null;
  settleAt: number;
  fails: boolean;
};
type FakeBatch = {
  id: number;
  label: string | null;
  source_currency: string;
  source_network: string | null;
  total_debit: string | null;
  total_fee: string | null;
  created_at: string;
  finished_at: string | null;
  items: FakeItem[];
};

export type FakeOptions = {
  /** Rates from the source currency (1 source = rate × currency). */
  rates?: Record<string, number>;
  /** Balance per account id. */
  balances?: Record<string, number>;
  /** Make the preview unpriceable (Stellar path with the catalog down). */
  unpriced?: boolean;
  /** Recipient names whose payout fails. */
  failNames?: string[];
  /** Fail every preview with this message. */
  previewError?: string;
  /** Milliseconds between payouts settling. */
  stepMs?: number;
};

const DEFAULT_RATES: Record<string, number> = { USDC: 1, USDT: 1, KES: 129.2, UGX: 3700, TZS: 2650, GHS: 15.6, NGN: 1540, USD: 1 };
const FROM_KES: Record<string, number> = { KES: 1, UGX: 28.6, TZS: 20.5, GHS: 0.121, NGN: 11.9, USDC: 1 / 129.2, USDT: 1 / 129.2, USD: 1 / 129.2 };

const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ status: "success", message: "ok", data }), { status, headers: { "Content-Type": "application/json" } });
const fail = (message: string, status = 422) =>
  new Response(JSON.stringify({ status: "error", message, data: null }), { status, headers: { "Content-Type": "application/json" } });

const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

export function installFakeMboka(opts: FakeOptions = {}): () => void {
  const batches: FakeBatch[] = [];
  const tokens = new Map<string, { accountId: string; label: string | null; items: Row[]; currency: string; network: string | null; debit: string | null; fee: string | null }>();
  const keys = new Map<string, number>();
  let nextId = 140;
  const stepMs = opts.stepMs ?? 1200;
  const original = window.fetch.bind(window);

  const sourceOf = (accountId: string) =>
    accountId.includes("kes") ? { currency: "KES", network: null } : accountId.includes("usdt") ? { currency: "USDT", network: "BASE" } : { currency: "USDC", network: "STELLAR" };

  const rateFor = (from: string, to: string) => {
    if (from === to) return 1;
    if (from === "KES") return FROM_KES[to] ?? 1;
    return (opts.rates ?? DEFAULT_RATES)[to] ?? 1;
  };

  const refresh = (b: FakeBatch) => {
    const now = Date.now();
    for (const i of b.items) {
      if (i.status === "completed" || i.status === "failed") continue;
      if (now >= i.settleAt) {
        if (i.fails) {
          i.status = "failed";
          i.failure_code = "quote_rejected";
          i.last_error = "Recipient number not registered for mobile money.";
        } else {
          i.status = "completed";
          i.completed_at = new Date().toISOString();
          i.tx_hash = i.rail === "stellar" ? `${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}` : null;
        }
      } else if (now >= i.settleAt - stepMs) {
        i.status = "processing";
      }
    }
    if (!b.finished_at && b.items.every((i) => i.status === "completed" || i.status === "failed")) b.finished_at = new Date().toISOString();
  };

  const out = (b: FakeBatch) => {
    refresh(b);
    const counts = { pending: 0, processing: 0, completed: 0, failed: 0 };
    for (const i of b.items) counts[i.status as keyof typeof counts] += 1;
    const status = b.finished_at ? (counts.failed === 0 ? "completed" : counts.completed === 0 ? "failed" : "partially_failed") : "processing";
    return {
      id: b.id,
      status,
      label: b.label,
      source_kind: b.source_currency === "USDC" ? "stellar_usdc" : "unified",
      source_currency: b.source_currency,
      source_network: b.source_network,
      total_debit: b.total_debit,
      total_fee: b.total_fee,
      total_items: b.items.length,
      created_at: b.created_at,
      finished_at: b.finished_at,
      counts,
      items: b.items.map(({ settleAt: _s, fails: _f, ...rest }) => rest),
    };
  };

  const preview = (body: Row) => {
    if (opts.previewError) return fail(opts.previewError);
    const accountId = String(body.account_id);
    const src = sourceOf(accountId);
    const rows = (body.rows as Row[]) ?? [];
    let total = 0;
    let fees = 0;
    const items = rows.map((r, idx) => {
      const amount = Number(r.amount);
      const currency = String(r.currency || "").toUpperCase();
      const phone = r.phone as string | undefined;
      const dest = (r.destination as string | undefined) ?? "";
      const rail = phone ? "mobile_money" : "stellar";
      let error: string | null = null;
      if (rail === "stellar" && src.currency === "USDC" && dest.startsWith("0x")) error = "USDC · Stellar can only pay Stellar (G…) wallets. Pay 0x wallets from a USDT account.";
      if (rail === "mobile_money" && !r.network) error = "Choose the mobile money network (M-Pesa, Airtel Money).";
      const rate = rateFor(src.currency, currency);
      const debit = amount / rate;
      const fee = rail === "mobile_money" ? Math.max(0.05, debit * 0.008) : 0.01;
      if (!error) {
        total += debit + fee;
        fees += fee;
      }
      return {
        row_index: idx + 1,
        rail,
        recipient_label: phone || dest,
        recipient_name: (r.recipient_name as string) || null,
        amount: String(r.amount),
        currency,
        status: error ? "error" : "ready",
        error,
        destination_name: rail === "mobile_money" ? String(r.network || "") : "Stellar wallet",
        ...(opts.unpriced
          ? {}
          : { fee: money(fee), debit: money(debit + fee), receive_amount: String(r.amount), receive_currency: currency, rate: currency === src.currency ? null : String(rate) }),
        country_code: (r.country as string) || null,
        reference: (r.reference as string) || null,
      };
    });
    const ready = items.filter((i) => i.status === "ready");
    if (!ready.length) return fail("None of these rows can be paid yet. Fix them and try again.");
    const available = opts.balances?.[accountId] ?? (src.currency === "KES" ? 1_250_000 : 25_000);
    const token = `tok_${Math.random().toString(36).slice(2)}`;
    tokens.set(token, {
      accountId,
      label: (body.label as string) || null,
      items: ready,
      currency: src.currency,
      network: src.network,
      debit: opts.unpriced ? null : money(total),
      fee: opts.unpriced ? null : money(fees),
    });
    if (typeof body.idempotency_key === "string") keys.set(token, 0);
    return ok(
      {
        preview_token: token,
        label: body.label ?? null,
        total_items: ready.length,
        ready_count: ready.length,
        error_count: items.length - ready.length,
        source: { account_id: accountId, currency: src.currency, network: src.network, kind: src.currency === "USDC" ? "stellar_usdc" : "unified", available: money(available) },
        totals: {
          currency: src.currency,
          total_debit: opts.unpriced ? "0" : money(total),
          total_fee: opts.unpriced ? "0" : money(fees),
          complete: !opts.unpriced,
          covered: opts.unpriced ? null : total <= available,
          shortfall: opts.unpriced ? null : money(Math.max(0, total - available)),
        },
        items,
      },
      201,
    );
  };

  const confirm = (body: Row) => {
    const token = String(body.preview_token);
    const t = tokens.get(token);
    if (!t) return fail("This preview has expired. Check the payment again.", 410);
    const existing = keys.get(token);
    if (existing) return ok(out(batches.find((b) => b.id === existing)!), 201);
    const now = Date.now();
    const id = nextId++;
    const b: FakeBatch = {
      id,
      label: t.label,
      source_currency: t.currency,
      source_network: t.network,
      total_debit: t.debit,
      total_fee: t.fee,
      created_at: new Date().toISOString(),
      finished_at: null,
      items: t.items.map((r, n) => ({
        id: id * 100 + n + 1,
        row_index: Number(r.row_index),
        rail: String(r.rail),
        recipient_label: String(r.recipient_label),
        recipient_name: (r.recipient_name as string) ?? null,
        amount: String(r.amount),
        currency: String(r.currency),
        country_code: (r.country_code as string) ?? null,
        reference: (r.reference as string) ?? null,
        status: "pending",
        failure_code: null,
        last_error: null,
        debit_amount: String(r.debit ?? ""),
        debit_currency: t.currency,
        rate: (r.rate as string) ?? null,
        receipt_no: `MBK-${id}-${String(r.row_index).padStart(3, "0")}`,
        completed_at: null,
        tx_hash: null,
        settleAt: now + stepMs * (n + 2),
        fails: (opts.failNames ?? []).includes(String(r.recipient_name)),
      })),
    };
    batches.unshift(b);
    keys.set(token, id);
    return ok(out(b), 201);
  };

  const pdf = (title: string) =>
    new Response(new Blob([`%PDF-1.4\n% ${title}\n`], { type: "application/pdf" }), {
      status: 200,
      headers: { "content-disposition": `attachment; filename="${title}.pdf"` },
    });

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const path = url.replace(/^https?:\/\/[^/]+/, "");
    if (!path.startsWith("/api/mboka/")) return original(input, init);
    await new Promise((r) => setTimeout(r, 450));
    const method = (init?.method || "GET").toUpperCase();
    const body = init?.body ? (JSON.parse(String(init.body)) as Row) : {};
    const p = path.slice("/api/mboka".length).split("?")[0];
    if (method === "POST" && p === "/v1/payouts/batches/preview") return preview(body);
    if (method === "POST" && p === "/v1/payouts/batches/confirm") return confirm(body);
    const m = /\/payout-batches(?:\/(\d+))?(\/sync|\/export|\/items\/(\d+)\/receipt)?$/.exec(p);
    if (m) {
      if (!m[1]) return ok({ entity_id: "pcus_1", account_id: "acc", batches: batches.map(out) });
      const b = batches.find((x) => x.id === Number(m[1]));
      if (!b) return fail("Payment not found.", 404);
      if (m[2] === "/export") {
        if (path.includes("format=csv"))
          return new Response(new Blob(["row,recipient_name,amount\n"], { type: "text/csv" }), {
            status: 200,
            headers: { "content-disposition": `attachment; filename="mboka-run-${b.id}.csv"` },
          });
        return pdf(`mboka-run-${b.id}`);
      }
      if (m[3]) return pdf(`mboka-receipt-${m[3]}`);
      return ok(out(b));
    }
    return fail(`Not faked in Storybook: ${method} ${p}`, 404);
  };
  return () => {
    window.fetch = original;
  };
}
