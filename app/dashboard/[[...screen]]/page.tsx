import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DashboardApp from "@/components/DashboardApp";
import DashboardErrorBoundary from "@/components/DashboardErrorBoundary";
import { routeForSegments } from "@/lib/navigation/dashboardRoutes";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// One page serves every dashboard URL (/dashboard, /dashboard/transactions,
// …). The segment picks the initial screen, so a shared or refreshed URL
// opens the right screen on the first render (no flash of Home). After that
// DashboardApp keeps the URL in sync itself without remounting.
export default async function DashboardPage(props: { params: Promise<{ screen?: string[] }> }) {
  const { screen } = await props.params;
  const route = routeForSegments(screen);
  if (!route) notFound();
  return (
    <DashboardErrorBoundary>
      <DashboardApp startScreen={route.screen} startAcctKey={route.selectedAcctKey} />
    </DashboardErrorBoundary>
  );
}
