// Server-only. The public pay page (/pay/{id}) talks to Mboka's public
// payment-link API through these handlers, so Mboka rate-limits each payer by
// the IP this server signs rather than by this server's own address. Ids are
// checked before anything is forwarded; bodies are rebuilt from known fields.
import { NextRequest, NextResponse } from "next/server";
import { callMboka, passthroughJson } from "@/lib/server/mbokaCall";
import { clientIpFrom } from "@/lib/server/mbokaSignature";
import { rejectCrossOrigin } from "@/lib/server/sameOrigin";

const LINK_ID = /^pl_[A-Za-z0-9_-]{20,40}$/;
const PAYMENT_ID = /^plp_[A-Za-z0-9_-]{20,40}$/;
const MAX_BODY_BYTES = 4_096;

const upstreamPath = (linkId: string) => `/api/public/v1/payment-links/${linkId}`;

function envelope(status: number, message: string): Response {
  return NextResponse.json({ status: "error", message, data: null }, { status, headers: { "Cache-Control": "no-store" } });
}

const notFound = () => envelope(404, "Payment link not found.");
const unreachable = () => envelope(502, "We couldn't load this payment. Try again in a few minutes.");

async function forward(request: NextRequest, path: string, init: RequestInit): Promise<Response> {
  try {
    const upstream = await callMboka(path, init, clientIpFrom(request.headers));
    const res = await passthroughJson(upstream);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch {
    return unreachable();
  }
}

export async function getLink(request: NextRequest, linkId: string): Promise<Response> {
  if (!LINK_ID.test(linkId)) return notFound();
  return forward(request, upstreamPath(linkId), { method: "GET" });
}

export async function getPayment(request: NextRequest, linkId: string, paymentId: string): Promise<Response> {
  if (!LINK_ID.test(linkId) || !PAYMENT_ID.test(paymentId)) return notFound();
  return forward(request, `${upstreamPath(linkId)}/payments/${paymentId}`, { method: "GET" });
}

function pickPaymentBody(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const payer = (r.payer && typeof r.payer === "object" ? r.payer : {}) as Record<string, unknown>;
  const body: Record<string, unknown> = {
    method: r.method,
    payer: {
      name: payer.name,
      ...(typeof payer.email === "string" && payer.email ? { email: payer.email } : {}),
      ...(typeof payer.phone === "string" && payer.phone ? { phone: payer.phone } : {}),
      ...(typeof payer.channel === "string" && payer.channel ? { channel: payer.channel } : {}),
    },
  };
  if (typeof r.country_code === "string" && r.country_code) body.country_code = r.country_code;
  if (typeof r.amount === "string" && r.amount) body.amount = r.amount;
  if (typeof r.quote_id === "string" && r.quote_id) body.quote_id = r.quote_id;
  if (typeof r.source_chain === "string" && r.source_chain) body.source_chain = r.source_chain;
  return body;
}

export async function quotePayment(request: NextRequest, linkId: string): Promise<Response> {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  if (!LINK_ID.test(linkId)) return notFound();
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return envelope(413, "That request is too large.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return envelope(400, "Send the quote details as JSON.");
  }
  if (!parsed || typeof parsed !== "object") return envelope(400, "Send the quote details as JSON.");
  const r = parsed as Record<string, unknown>;
  const body = {
    pay_currency: r.pay_currency,
    method: r.method,
    ...(typeof r.amount === "string" && r.amount ? { amount: r.amount } : {}),
  };
  return forward(request, `${upstreamPath(linkId)}/quotes`, { method: "POST", body: JSON.stringify(body) });
}

/** Mobile money networks for a payer country (links that collect from other African countries). */
export async function getCollectNetworks(request: NextRequest, linkId: string): Promise<Response> {
  if (!LINK_ID.test(linkId)) return notFound();
  const country = (request.nextUrl.searchParams.get("country_code") || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return envelope(400, "Pick the country you are paying from.");
  const method = request.nextUrl.searchParams.get("method") === "bank_collect" ? "bank_collect" : "momo_collect";
  return forward(request, `${upstreamPath(linkId)}/collect/networks?country_code=${country}&method=${method}`, { method: "GET" });
}

const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value.trim() : undefined);

/** Rebuilds the collect quote from known fields only. The payer's ID details pass through and are never logged. */
function pickCollectBody(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const payer = (r.payer && typeof r.payer === "object" ? r.payer : {}) as Record<string, unknown>;
  const identity = (r.identity && typeof r.identity === "object" ? r.identity : {}) as Record<string, unknown>;
  const extraId = text(identity.additional_id_number);
  const amount = text(r.amount);
  return {
    method: r.method === "bank_collect" ? "bank_collect" : "momo_collect",
    country_code: r.country_code,
    network_id: r.network_id,
    phone: r.phone,
    payer: { name: payer.name, ...(text(payer.email) ? { email: text(payer.email) } : {}) },
    identity: {
      dob: identity.dob,
      id_type: identity.id_type,
      id_number: identity.id_number,
      address: identity.address,
      ...(extraId ? { additional_id_number: extraId } : {}),
    },
    ...(amount ? { amount } : {}),
  };
}

export async function quoteCollect(request: NextRequest, linkId: string): Promise<Response> {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  if (!LINK_ID.test(linkId)) return notFound();
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return envelope(413, "That request is too large.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return envelope(400, "Send the payment details as JSON.");
  }
  const picked = pickCollectBody(parsed);
  if (!picked) return envelope(400, "Send the payment details as JSON.");
  return forward(request, `${upstreamPath(linkId)}/collect/quotes`, { method: "POST", body: JSON.stringify(picked) });
}

/** Rate, fee and totals as the payer types. Read-only upstream, so it needs no origin check beyond the body shape. */
export async function estimatePayment(request: NextRequest, linkId: string): Promise<Response> {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  if (!LINK_ID.test(linkId)) return notFound();
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return envelope(413, "That request is too large.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return envelope(400, "Send the amount as JSON.");
  }
  if (!parsed || typeof parsed !== "object") return envelope(400, "Send the amount as JSON.");
  const r = parsed as Record<string, unknown>;
  const country = text(r.country_code);
  const amount = text(r.amount);
  const body = {
    method: r.method,
    pay_currency: r.pay_currency,
    side: r.side === "pay" ? "pay" : "receive",
    ...(country ? { country_code: country } : {}),
    ...(amount ? { amount } : {}),
  };
  return forward(request, `${upstreamPath(linkId)}/estimate`, { method: "POST", body: JSON.stringify(body) });
}

export async function getInstructions(request: NextRequest, linkId: string, paymentId: string): Promise<Response> {
  if (!LINK_ID.test(linkId) || !PAYMENT_ID.test(paymentId)) return notFound();
  return forward(request, `${upstreamPath(linkId)}/payments/${paymentId}/instructions`, { method: "GET" });
}

export async function startPayment(request: NextRequest, linkId: string): Promise<Response> {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  if (!LINK_ID.test(linkId)) return notFound();
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return envelope(413, "That request is too large.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return envelope(400, "Send the payment details as JSON.");
  }
  const body = pickPaymentBody(parsed);
  if (!body) return envelope(400, "Send the payment details as JSON.");
  return forward(request, `${upstreamPath(linkId)}/payments`, { method: "POST", body: JSON.stringify(body) });
}

/** Navigation target: 303 to the bank step, or back to the pay page when there isn't one. */
export async function checkout(request: NextRequest, linkId: string, paymentId: string): Promise<Response> {
  if (!LINK_ID.test(linkId) || !PAYMENT_ID.test(paymentId)) return notFound();
  const back = new URL(`/pay/${linkId}`, request.nextUrl.origin);
  back.searchParams.set("payment", paymentId);
  back.searchParams.set("bank", "unavailable");
  const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

  let location: string | null = null;
  try {
    const upstream = await callMboka(
      `${upstreamPath(linkId)}/payments/${paymentId}/checkout`,
      { method: "GET", redirect: "manual" },
      clientIpFrom(request.headers),
    );
    if (upstream.status >= 300 && upstream.status < 400) location = upstream.headers.get("location");
  } catch {
    location = null;
  }

  let target: URL | null = null;
  try {
    target = location ? new URL(location) : null;
  } catch {
    target = null;
  }
  if (!target || target.protocol !== "https:" || target.username || target.password) {
    return NextResponse.redirect(back, { status: 303, headers });
  }
  return NextResponse.redirect(target, { status: 303, headers });
}
