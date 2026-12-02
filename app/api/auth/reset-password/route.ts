import { NextRequest } from "next/server";
import { callMboka, passthroughJson } from "@/lib/server/mbokaCall";
import { clientIpFrom } from "@/lib/server/mbokaSignature";

export async function POST(request: NextRequest): Promise<Response> {
  const body = await request.text();
  const upstream = await callMboka("/api/auth/password/reset", { method: "POST", body }, clientIpFrom(request.headers));
  return passthroughJson(upstream);
}
