import { NextRequest } from "next/server";
import { startPayment } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string }> };

/** Public: start paying a link (open banking or Interac). */
export async function POST(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return startPayment(request, id);
}
