import { NextRequest } from "next/server";
import { getPayment } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string; paymentId: string }> };

/** Public: status of one payment on a link. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { id, paymentId } = await context.params;
  return getPayment(request, id, paymentId);
}
