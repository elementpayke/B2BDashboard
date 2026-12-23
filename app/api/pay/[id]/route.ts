import { NextRequest } from "next/server";
import { getLink } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string }> };

/** Public: the payment link a payer opened on /pay/{id}. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return getLink(request, id);
}
