import { NextRequest } from "next/server";
import { getCollectNetworks } from "@/lib/server/payLinkProxy";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return getCollectNetworks(request, id);
}
