import { loadPayoutCountriesOrEmpty } from "@/features/marketing/coverage";
import { buildLlmsTxt } from "@/features/marketing/llms";

// Per request so an outage is never cached as the listing; the catalog
// fetch itself is cached for 24h (features/marketing/coverage.ts).
export const dynamic = "force-dynamic";

export async function GET() {
  const body = buildLlmsTxt(await loadPayoutCountriesOrEmpty());
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
