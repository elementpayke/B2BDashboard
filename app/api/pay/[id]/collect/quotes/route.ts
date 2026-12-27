import { NextRequest } from "next/server";
import { quoteCollect } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return quoteCollect(request, id);
}
