import { NextRequest } from "next/server";
import { checkout } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string; paymentId: string }> };

/** Public navigation: continue to the payer's bank, or back to the pay page. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { id, paymentId } = await context.params;
  return checkout(request, id, paymentId);
}
