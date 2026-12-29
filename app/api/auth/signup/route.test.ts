import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { callMboka, verifyTurnstileToken } = vi.hoisted(() => ({
  callMboka: vi.fn(),
  verifyTurnstileToken: vi.fn(),
}));
vi.mock("@/lib/server/mbokaCall", () => ({
  callMboka,
  passthroughJson: (r: Response) => r,
}));
vi.mock("@/lib/server/turnstile", () => ({ verifyTurnstileToken }));
vi.mock("@/lib/server/sameOrigin", () => ({ rejectCrossOrigin: () => null }));

import { POST } from "./route";
import { POST as oldPOST } from "../nipishe/mpya/route";

function request(): NextRequest {
  return new NextRequest("https://app.example/api/auth/signup", {
    method: "POST",
    headers: { "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify({ business_name: "Acme Ltd", email: "a@acme.co", password: "x", turnstileToken: "t" }),
  });
}

describe("POST /api/auth/signup", () => {
  beforeEach(() => {
    callMboka.mockResolvedValue(new Response("{}", { status: 200 }));
    verifyTurnstileToken.mockResolvedValue(true);
  });
  afterEach(() => vi.clearAllMocks());

  it("forwards signup to Mboka with the user's IP and without the bot token", async () => {
    const res = await POST(request());
    expect(res.status).toBe(200);
    const [path, init, ip] = callMboka.mock.calls[0];
    expect(path).toBe("/api/auth/nipishe/mpya");
    expect(JSON.parse(init.body)).toEqual({ business_name: "Acme Ltd", email: "a@acme.co", password: "x" });
    expect(ip).toBe("203.0.113.9");
  });

  it("refuses before calling Mboka when the bot check fails", async () => {
    verifyTurnstileToken.mockResolvedValue(false);
    const res = await POST(request());
    expect(res.status).toBe(400);
    expect(callMboka).not.toHaveBeenCalled();
  });

  it("serves the old path with the same handler", () => {
    expect(oldPOST).toBe(POST);
  });

  it("refuses a denylisted client IP before calling Mboka", async () => {
    const req = new NextRequest("https://app.example/api/auth/signup", {
      method: "POST",
      headers: { "x-forwarded-for": "176.111.37.5" },
      body: JSON.stringify({ business_name: "Acme Ltd", email: "a@acme.co", password: "x", turnstileToken: "t" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(callMboka).not.toHaveBeenCalled();
  });

  it("refuses throwaway signup email and still allows Gmail", async () => {
    const throwaway = new NextRequest("https://app.example/api/auth/signup", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.9" },
      body: JSON.stringify({
        business_name: "Acme Ltd",
        email: "alias@simplelogin.fr",
        password: "x",
        turnstileToken: "t",
      }),
    });
    const blocked = await POST(throwaway);
    expect(blocked.status).toBe(400);
    expect(callMboka).not.toHaveBeenCalled();

    const gmail = new NextRequest("https://app.example/api/auth/signup", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.9" },
      body: JSON.stringify({
        business_name: "Acme Ltd",
        email: "merchant@gmail.com",
        password: "x",
        turnstileToken: "t",
      }),
    });
    const ok = await POST(gmail);
    expect(ok.status).toBe(200);
    expect(callMboka).toHaveBeenCalled();
  });
});
