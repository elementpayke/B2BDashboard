import { NextRequest } from "next/server";
import { estimatePayment } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return estimatePayment(request, id);
}
