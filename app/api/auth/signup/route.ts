import { NextRequest, NextResponse } from "next/server";
import { authDenylistRejection } from "@/lib/server/authDenylist";
import { callMboka, passthroughJson } from "@/lib/server/mbokaCall";
import { clientIpFrom } from "@/lib/server/mbokaSignature";
import { rejectCrossOrigin } from "@/lib/server/sameOrigin";
import { verifyTurnstileToken } from "@/lib/server/turnstile";

/**
 * Public business signup — paired with app/signup/page.tsx. Forwards to
 * Mboka-Backend's /api/auth/nipishe/mpya (app/routes/auth.py), which keeps its
 * old name; the signed path must match it.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const blocked = rejectCrossOrigin(request);
  if (blocked) return blocked;

  const { turnstileToken, ...credentials } = (await request.json()) as {
    turnstileToken?: string;
    [key: string]: unknown;
  };

  const remoteip = clientIpFrom(request.headers);
  const denied = authDenylistRejection({
    ip: remoteip,
    email: typeof credentials.email === "string" ? credentials.email : null,
  });
  if (denied) {
    return NextResponse.json(
      { status: "error", message: denied.message, data: null },
      { status: denied.status },
    );
  }
  const turnstileOk = await verifyTurnstileToken(turnstileToken, remoteip);
  if (!turnstileOk) {
    return NextResponse.json(
      { status: "error", message: "Verification failed. Please try again.", data: null },
      { status: 400 },
    );
  }

  const upstream = await callMboka("/api/auth/nipishe/mpya", {
    method: "POST",
    body: JSON.stringify(credentials),
  }, remoteip);
  return passthroughJson(upstream);
}
