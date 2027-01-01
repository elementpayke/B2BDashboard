import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const call = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/mbokaCall", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/server/mbokaCall")>();
  return { ...real, callMboka: call };
});

import { checkout, estimatePayment, getLink, getPayment, startPayment } from "./payLinkProxy";

const LINK = "pl_" + "a".repeat(24);
const PAY = "plp_" + "b".repeat(24);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function req(url: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) {
  return new NextRequest(new URL(url, "https://app.mboka.test"), {
    method: init.method ?? "GET",
    body: init.body,
    headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1", ...(init.headers ?? {}) },
  });
}

beforeEach(() => {
  call.mockReset();
});

describe("payLinkProxy", () => {
  it("forwards a link read with the payer IP and no-store", async () => {
    call.mockResolvedValue(json(200, { status: "success", data: { id: LINK } }));
    const res = await getLink(req(`/api/pay/${LINK}`), LINK);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(call).toHaveBeenCalledWith(`/api/public/v1/payment-links/${LINK}`, { method: "GET" }, "203.0.113.9");
  });

  it("rejects malformed ids without calling Mboka", async () => {
    for (const bad of ["pl_short", "../../v1/entities", "pl_" + "a".repeat(24) + "/x"]) {
      const res = await getLink(req("/api/pay/x"), bad);
      expect(res.status).toBe(404);
    }
    expect((await getPayment(req("/api/pay/x"), LINK, "nope")).status).toBe(404);
    expect(call).not.toHaveBeenCalled();
  });

  it("forwards only the allowed payment fields", async () => {
    call.mockResolvedValue(json(201, { status: "success", data: { id: PAY } }));
    const body = JSON.stringify({
      method: "open_banking",
      payer: { name: "Ada", email: "ada@example.com", extra: "x" },
      country_code: "FR",
      amount: "1.00",
    });
    const res = await startPayment(
      req(`/api/pay/${LINK}/payments`, { method: "POST", body, headers: { origin: "https://app.mboka.test" } }),
      LINK,
    );
    expect(res.status).toBe(201);
    const [path, init, ip] = call.mock.calls[0];
    expect(path).toBe(`/api/public/v1/payment-links/${LINK}/payments`);
    expect(ip).toBe("203.0.113.9");
    expect(JSON.parse(init.body)).toEqual({
      method: "open_banking",
      payer: { name: "Ada", email: "ada@example.com" },
      country_code: "FR",
      amount: "1.00",
    });
  });

  it("forwards amount, quote, and chain when the payer sends them", async () => {
    call.mockResolvedValue(json(201, { status: "success", data: { id: PAY } }));
    const body = JSON.stringify({
      method: "crypto",
      payer: { name: "Ada", email: "ada@example.com", phone: "+254700000000" },
      amount: "12.50",
      quote_id: "plq_" + "c".repeat(24),
      source_chain: "stellar",
      secret: "drop-me",
    });
    const res = await startPayment(
      req(`/api/pay/${LINK}/payments`, { method: "POST", body, headers: { origin: "https://app.mboka.test" } }),
      LINK,
    );
    expect(res.status).toBe(201);
    const [, init] = call.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({
      method: "crypto",
      payer: { name: "Ada", email: "ada@example.com", phone: "+254700000000" },
      amount: "12.50",
      quote_id: "plq_" + "c".repeat(24),
      source_chain: "stellar",
    });
  });

  it("leaves the email out for a mobile money payer who gave none", async () => {
    call.mockResolvedValue(json(201, { status: "success", data: { id: PAY } }));
    const body = JSON.stringify({ method: "mpesa", payer: { name: "Amina", phone: "0712345678", email: "" } });
    await startPayment(
      req(`/api/pay/${LINK}/payments`, { method: "POST", body, headers: { origin: "https://app.mboka.test" } }),
      LINK,
    );
    const [, init] = call.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ method: "mpesa", payer: { name: "Amina", phone: "0712345678" } });
  });

  it("forwards only the known collect fields and checks the country", async () => {
    const { getCollectNetworks, quoteCollect } = await import("./payLinkProxy");
    call.mockResolvedValue(json(200, { status: "success", data: {} }));
    expect((await getCollectNetworks(req(`/api/pay/${LINK}/collect/networks?country_code=../x`), LINK)).status).toBe(400);
    await getCollectNetworks(req(`/api/pay/${LINK}/collect/networks?country_code=ug`), LINK);
    expect(call.mock.calls[0][0]).toBe(`/api/public/v1/payment-links/${LINK}/collect/networks?country_code=UG&method=momo_collect`);
    await getCollectNetworks(req(`/api/pay/${LINK}/collect/networks?country_code=ng&method=bank_collect`), LINK);
    await getCollectNetworks(req(`/api/pay/${LINK}/collect/networks?country_code=ng&method=../admin`), LINK);
    expect(call.mock.calls[1][0]).toContain("country_code=NG&method=bank_collect");
    expect(call.mock.calls[2][0]).toContain("country_code=NG&method=momo_collect");

    const body = JSON.stringify({
      country_code: "UG",
      network_id: "net_mtn",
      phone: "0772123456",
      payer: { name: "Amina Yusuf", email: "amina@example.com", extra: "x" },
      identity: { dob: "1991-03-14", id_type: "passport", id_number: "A1", address: "1 Main Street", additional_id_number: "", secret: "x" },
      wallet_address: "0xattacker",
    });
    await quoteCollect(req(`/api/pay/${LINK}/collect/quotes`, { method: "POST", body, headers: { origin: "https://app.mboka.test" } }), LINK);
    const [path, init] = call.mock.calls[3];
    expect(path).toBe(`/api/public/v1/payment-links/${LINK}/collect/quotes`);
    expect(JSON.parse(init.body)).toEqual({
      method: "momo_collect",
      country_code: "UG",
      network_id: "net_mtn",
      phone: "0772123456",
      payer: { name: "Amina Yusuf", email: "amina@example.com" },
      identity: { dob: "1991-03-14", id_type: "passport", id_number: "A1", address: "1 Main Street" },
    });
    const cross = await quoteCollect(req(`/api/pay/${LINK}/collect/quotes`, { method: "POST", body, headers: { origin: "https://evil.example" } }), LINK);
    expect(cross.status).toBe(403);
  });

  it("forwards an estimate with only the fields Mboka reads, keeping its answer and any field it names", async () => {
    const post = (body: unknown, headers: Record<string, string> = { origin: "https://app.mboka.test" }) =>
      estimatePayment(req(`/api/pay/${LINK}/estimate`, { method: "POST", body: JSON.stringify(body), headers }), LINK);
    call.mockResolvedValue(json(400, { status: "error", message: "The least you can pay is 5.00 USD.", data: { field: "amount" } }));
    const res = await post({ method: "mpesa", pay_currency: "KES", country_code: "KE", amount: "100.00", side: "pay", entity_id: "pcus_x", quote_id: "plq_x" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ status: "error", message: "The least you can pay is 5.00 USD.", data: { field: "amount" } });
    const [path, init, ip] = call.mock.calls[0]!;
    expect(path).toBe(`/api/public/v1/payment-links/${LINK}/estimate`);
    expect(ip).toBe("203.0.113.9");
    expect(JSON.parse(init.body)).toEqual({ method: "mpesa", pay_currency: "KES", country_code: "KE", amount: "100.00", side: "pay" });

    call.mockClear();
    call.mockResolvedValue(json(200, { status: "success", data: {} }));
    await post({ method: "interac", pay_currency: "CAD", side: "sideways" });
    expect(JSON.parse(call.mock.calls[0]![1].body)).toEqual({ method: "interac", pay_currency: "CAD", side: "receive" });
  });

  it("refuses estimates from another site, for a bad link id, or that aren't JSON", async () => {
    const at = (body: string, headers: Record<string, string>, id = LINK) =>
      estimatePayment(req(`/api/pay/${id}/estimate`, { method: "POST", body, headers }), id);
    expect((await at("{}", { origin: "https://evil.example" })).status).toBe(403);
    expect((await at("{}", { origin: "https://app.mboka.test" }, "pl_short")).status).toBe(404);
    expect((await at("not json", { origin: "https://app.mboka.test" })).status).toBe(400);
    expect((await at(JSON.stringify({ amount: "9".repeat(5000) }), { origin: "https://app.mboka.test" })).status).toBe(413);
    expect(call).not.toHaveBeenCalled();
  });

  it("refuses cross-origin and non-JSON payment starts", async () => {
    const cross = await startPayment(
      req(`/api/pay/${LINK}/payments`, { method: "POST", body: "{}", headers: { origin: "https://evil.example" } }),
      LINK,
    );
    expect(cross.status).toBe(403);
    const junk = await startPayment(req(`/api/pay/${LINK}/payments`, { method: "POST", body: "not json" }), LINK);
    expect(junk.status).toBe(400);
    expect(call).not.toHaveBeenCalled();
  });

  it("passes the bank-step redirect through when it is https", async () => {
    call.mockResolvedValue(new Response(null, { status: 303, headers: { location: "https://app.nuvion.co/checkout/s1" } }));
    const res = await checkout(req(`/api/pay/${LINK}/payments/${PAY}/checkout`), LINK, PAY);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://app.nuvion.co/checkout/s1");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(call.mock.calls[0][1]).toMatchObject({ method: "GET", redirect: "manual" });
  });

  it("sends the payer back to the pay page when there is no bank step", async () => {
    for (const upstream of [
      json(409, { status: "error", message: "no bank step" }),
      new Response(null, { status: 303, headers: { location: "http://insecure.example/x" } }),
      new Response(null, { status: 303, headers: { location: "javascript:alert(1)" } }),
    ]) {
      call.mockResolvedValueOnce(upstream);
      const res = await checkout(req(`/api/pay/${LINK}/payments/${PAY}/checkout`), LINK, PAY);
      expect(res.status).toBe(303);
      expect(res.headers.get("location")).toBe(`https://app.mboka.test/pay/${LINK}?payment=${PAY}&bank=unavailable`);
    }
  });

  it("fails closed when Mboka is unreachable", async () => {
    call.mockImplementation(async () => {
      throw new TypeError("fetch failed");
    });
    const res = await getLink(req(`/api/pay/${LINK}`), LINK);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      status: "error",
      message: "We couldn't load this payment. Try again in a few minutes.",
      data: null,
    });
  });
});
