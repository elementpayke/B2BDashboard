import { NextRequest, NextResponse } from "next/server";
import { authDenylistRejection } from "@/lib/server/authDenylist";
import { callMboka, passthroughJson } from "@/lib/server/mbokaCall";
import { clientIpFrom } from "@/lib/server/mbokaSignature";
import { rejectCrossOrigin } from "@/lib/server/sameOrigin";

export async function POST(request: NextRequest): Promise<Response> {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;
  const body = await request.text();
  let email: string | null = null;
  try {
    email = (JSON.parse(body) as { email?: string }).email ?? null;
  } catch {
    email = null;
  }
  const denied = authDenylistRejection({ ip: clientIpFrom(request.headers), email });
  if (denied) {
    return NextResponse.json({ status: "error", message: denied.message, data: null }, { status: denied.status });
  }
  const upstream = await callMboka("/api/auth/resend-verification", {
    method: "POST",
    body,
  }, clientIpFrom(request.headers));
  // Soften enumeration: always return a generic success envelope to the client
  // when upstream used a distinct not-found message. Preserve real rate-limit /
  // validation failures (4xx other than 404).
  if (upstream.status === 404) {
    return Response.json(
      {
        status: "success",
        message: "If an account exists for that email, a verification code was sent.",
        data: { ok: true },
      },
      { status: 200 },
    );
  }
  return passthroughJson(upstream);
}
