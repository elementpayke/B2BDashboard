import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { QK } from "@/lib/api/queryKeys";
import { fixtureAccounts, fixtureRows, fixtureRunProcessing, fixtureRunsList } from "./payouts.fixtures";
import PayoutsScreen from "./PayoutsScreen";
import RunBuilder from "./RunBuilder";

const meta = { title: "Features/Payouts" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seeded cache: no network calls, so stories render the same everywhere. */
function seededClient() {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchInterval: false } } });
  const a = fixtureAccounts[0];
  c.setQueryData([QK.payoutRuns, a.entityId, a.id], fixtureRunsList);
  for (const run of fixtureRunsList) c.setQueryData([QK.payoutRun, a.id, run.batch_id], run);
  c.setQueryData([QK.supportedCatalog], null);
  return c;
}

const Frame = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={seededClient()}>
    <div className="bg-background p-6 text-foreground">{children}</div>
  </QueryClientProvider>
);

/** Runs list: tabs by status, progress per run, a resumable draft. */
export const RunsList: Story = {
  render: () => (
    <Frame>
      <PayoutsScreen sourceAccounts={fixtureAccounts} scopeId="story" />
    </Frame>
  ),
};

/** Builder with detected rows, inline problems and the cost panel. */
export const Builder: Story = {
  render: () => (
    <Frame>
      <RunBuilder
        sourceAccounts={fixtureAccounts}
        scopeId={null}
        initialName="December agents payout"
        initialRows={fixtureRows()}
        onCancel={() => undefined}
        onSubmitted={() => undefined}
      />
    </Frame>
  ),
};

/** A run in progress: live counts, per-row status, failure reasons. */
export const RunInProgress: Story = {
  render: () => (
    <Frame>
      <PayoutsScreen
        sourceAccounts={fixtureAccounts}
        scopeId={null}
        initialView={{ kind: "detail", batchId: fixtureRunProcessing.batch_id }}
      />
    </Frame>
  ),
};

/** Finished with exceptions: the resend action appears. */
export const RunNeedsAttention: Story = {
  render: () => (
    <Frame>
      <PayoutsScreen sourceAccounts={fixtureAccounts} scopeId={null} initialView={{ kind: "detail", batchId: "121" }} />
    </Frame>
  ),
};

/** No USDC balance yet. */
export const NoSourceAccount: Story = {
  render: () => (
    <Frame>
      <PayoutsScreen sourceAccounts={[]} scopeId={null} />
    </Frame>
  ),
};
