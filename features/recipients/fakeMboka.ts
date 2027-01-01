/**
 * Storybook-only stand-in for Mboka's `/v1/recipients` and `/v1/sends/options`
 * (through the `/api/mboka` BFF), seeded from ./fixtures. Never imported by
 * app code.
 */
import type { Recipient } from "@/lib/services/recipients";
import { ACTIVE, ACTIVITY, HISTORY, PETER, SEND_OPTIONS } from "./fixtures";

export type FakeRecipientOptions = {
  /** The list call fails. */
  failList?: boolean;
  /** Start with no recipients. */
  empty?: boolean;
  /** Unblock and replace answer `mfa_required` until a code is sent. */
  mfa?: boolean;
};

type Row = Record<string, unknown>;

const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ status: "success", message: "ok", data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const fail = (status: number, code: string, message: string, field: string | null = null, limit: Row | null = null) =>
  new Response(JSON.stringify({ status: "error", message, data: { error: { code, message, field, limit } } }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export function installFakeRecipients(opts: FakeRecipientOptions = {}): () => void {
  let people: Recipient[] = opts.empty ? [] : structuredClone([...ACTIVE, PETER]);
  const deleted = new Map<string, Recipient>();
  const original = window.fetch.bind(window);

  const counts = () => ({
    all: people.filter((r) => r.status === "active").length,
    individual: people.filter((r) => r.status === "active" && r.type === "individual").length,
    business: people.filter((r) => r.status === "active" && r.type === "business").length,
    blocked: people.filter((r) => r.status === "blocked").length,
  });
  const find = (id: string) => people.find((r) => r.id === id);
  const update = (id: string, patch: Partial<Recipient>) => {
    people = people.map((r) => (r.id === id ? { ...r, ...patch } : r));
    return find(id);
  };

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const [path, search = ""] = url.replace(/^https?:\/\/[^/]+/, "").split("?");
    const method = (init?.method || "GET").toUpperCase();
    const body = init?.body ? (JSON.parse(String(init.body)) as Row) : {};

    if (path === "/api/mboka/v1/sends/options") return ok(SEND_OPTIONS);
    if (!path.startsWith("/api/mboka/v1/recipients")) return original(input, init);
    await new Promise((r) => setTimeout(r, 250));
    const parts = path.replace("/api/mboka/v1/recipients", "").split("/").filter(Boolean);
    const params = new URLSearchParams(search);

    if (parts.length === 0 && method === "GET") {
      if (opts.failList) return fail(503, "unavailable", "Recipients are unavailable right now.");
      const status = params.get("status") ?? "active";
      const type = params.get("type");
      const q = (params.get("q") ?? "").toLowerCase();
      const rows = people.filter(
        (r) =>
          (status === "all" || r.status === status) &&
          (!type || r.type === type) &&
          (!q || [r.name, r.email, r.phone, ...r.routes.map((x) => x.account_masked)].join(" ").toLowerCase().includes(q)),
      );
      return ok({ recipients: rows, counts: counts() });
    }
    if (parts[0] === "check") {
      const account = String(body.account ?? "");
      return ok({
        valid: account.replace(/\D/g, "").length >= 6,
        error: account.replace(/\D/g, "").length >= 6 ? null : "Check the account number.",
        field: "account",
        account_masked: `•••• ${account.slice(-4)}`,
        name_check: "unavailable",
        holder_name: null,
        blocked: account.endsWith("201") ? { recipient_name: "Peter Otieno", reason: "suspected_fraud", at: "2026-10-09T09:00:00Z" } : null,
        duplicate: account.endsWith("4417") ? { recipient_id: "rcp_jane", name: "Jane Wanjiku", route_id: "rte_jane_kcb" } : null,
      });
    }
    if (parts[0] === "import") {
      const lines = String(body.csv ?? "").trim().split("\n").slice(1);
      const rows = lines.map((line, i) => {
        const name = line.split(",")[0] ?? "";
        const bad = !line.includes("dst_");
        return bad
          ? { row: i + 1, status: "error", name, message: "Add a destination_id and account, or leave both empty.", field: "destination_id" }
          : { row: i + 1, status: body.dry_run ? "ok" : "created", name };
      });
      const errors = rows.filter((r) => r.status === "error").length;
      return ok({ dry_run: body.dry_run, total: rows.length, ok: rows.length - errors, errors, rows });
    }
    if (parts.length === 0 && method === "POST") {
      const created: Recipient = {
        id: `rcp_${Date.now()}`,
        name: String(body.name),
        type: body.type === "business" ? "business" : "individual",
        email: (body.email as string) ?? null,
        phone: (body.phone as string) ?? null,
        status: "active",
        source: "manual",
        send_count: 0,
        routes: body.account
          ? [
              {
                route_id: `rte_${Date.now()}`,
                destination_id: String(body.destination_id),
                account_masked: `•••• ${String(body.account).slice(-4)}`,
                name_check: "unavailable",
                is_default: true,
                label: (body.label as string) ?? null,
              },
            ]
          : [],
      };
      people = [created, ...people];
      return ok(created, 201);
    }

    const id = parts[0];
    const r = find(id);
    if (!r && !(parts[1] === "restore" && deleted.has(id))) return fail(404, "recipient_not_found", "That recipient was not found.", "recipient_id");
    const action = parts[1];

    if (!action && method === "GET") return ok(r);
    if (!action && method === "PATCH") return ok(update(id, body as Partial<Recipient>));
    if (!action && method === "DELETE") {
      deleted.set(id, r!);
      people = people.filter((x) => x.id !== id);
      return ok({ id, deleted: true });
    }
    if (action === "restore") {
      const back = deleted.get(id)!;
      deleted.delete(id);
      people = [back, ...people];
      return ok(back);
    }
    if (action === "history") return ok({ events: HISTORY });
    if (action === "activity") return ok({ items: id === "rcp_jane" ? ACTIVITY : [] });
    if (action === "block") {
      return ok(update(id, { status: "blocked", block: { reason: String(body.reason), note: (body.note as string) ?? null, at: new Date().toISOString() } }));
    }
    if (action === "unblock") {
      if (opts.mfa && !body.mfa_code) return fail(403, "mfa_required", "Enter the 6-digit code from your authenticator app.", "mfa_code");
      return ok(update(id, { status: "active", block: null }));
    }
    if (action === "methods") {
      const methodId = parts[2];
      if (parts[3] === "replace") {
        if (opts.mfa && !body.mfa_code) return fail(403, "mfa_required", "Enter the 6-digit code from your authenticator app.", "mfa_code");
        return ok(update(id, { routes: r!.routes.map((x) => (x.route_id === methodId ? { ...x, account_masked: `•••• ${String(body.account).slice(-4)}` } : x)) }));
      }
      if (method === "PATCH") {
        return ok(
          update(id, {
            routes: r!.routes.map((x) => ({
              ...x,
              is_default: body.is_default ? x.route_id === methodId : x.is_default,
              label: x.route_id === methodId && "label" in body ? ((body.label as string) ?? null) : x.label,
            })),
          }),
        );
      }
      if (method === "DELETE") return ok(update(id, { routes: r!.routes.filter((x) => x.route_id !== methodId) }));
      if (method === "POST") {
        return ok(
          update(id, {
            routes: [
              ...r!.routes,
              {
                route_id: `rte_${Date.now()}`,
                destination_id: String(body.destination_id),
                account_masked: `•••• ${String(body.account).slice(-4)}`,
                name_check: "unavailable",
                is_default: Boolean(body.make_default) || r!.routes.length === 0,
                label: (body.label as string) ?? null,
              },
            ],
          }),
          201,
        );
      }
    }
    return fail(404, "not_found", "Not found.");
  };
  return () => {
    window.fetch = original;
  };
}
