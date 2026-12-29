import { NextRequest, NextResponse } from "next/server";
import { authDenylistRejection } from "@/lib/server/authDenylist";
import { callMboka, passthroughJson } from "@/lib/server/mbokaCall";
import { clientIpFrom } from "@/lib/server/mbokaSignature";
import { rejectCrossOrigin } from "@/lib/server/sameOrigin";

/**
 * GET: Mboka verification emails historically pointed at this API URL.
 * Redirect into the dashboard verify UI. Credentials go in the URL fragment
 * (not the query string) so they are not logged with the /verify-email request.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const email = (request.nextUrl.searchParams.get("email") || "").trim();
  const code = (request.nextUrl.searchParams.get("code") || "").trim();
  const dest = new URL("/verify-email", request.url);
  if (email || code) {
    const hash = new URLSearchParams();
    if (email) hash.set("email", email);
    if (code) hash.set("code", code);
    dest.hash = hash.toString();
  }
  return NextResponse.redirect(dest);
}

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
  const upstream = await callMboka("/api/auth/verify-email", { method: "POST", body }, clientIpFrom(request.headers));
  return passthroughJson(upstream);
}
