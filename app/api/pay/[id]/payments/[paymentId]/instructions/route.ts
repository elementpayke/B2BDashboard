import { NextRequest } from "next/server";
import { getInstructions } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string; paymentId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { id, paymentId } = await context.params;
  return getInstructions(request, id, paymentId);
}
