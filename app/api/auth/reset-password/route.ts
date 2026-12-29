import { NextRequest, NextResponse } from "next/server";
import { authDenylistRejection } from "@/lib/server/authDenylist";
import { callMboka, passthroughJson } from "@/lib/server/mbokaCall";
import { clientIpFrom } from "@/lib/server/mbokaSignature";

export async function POST(request: NextRequest): Promise<Response> {
  const denied = authDenylistRejection({ ip: clientIpFrom(request.headers) });
  if (denied) {
    return NextResponse.json({ status: "error", message: denied.message, data: null }, { status: denied.status });
  }
  const body = await request.text();
  const upstream = await callMboka("/api/auth/password/reset", { method: "POST", body }, clientIpFrom(request.headers));
  return passthroughJson(upstream);
}
