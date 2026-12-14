import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as React from "react";
import { installFakeMboka, type FakeOptions } from "./fakeMboka";
import PayoutsScreen from "./PayoutsScreen";
import type { FundingSource } from "./sources";

const meta = { title: "Features/Payouts (send to many)" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const SOURCES: FundingSource[] = [
  { kind: "stablecoin", entityId: "pcus_1", accountId: "acc_usdc", currency: "USDC", network: "Stellar", label: "USDC · Stellar", available: "25000.00", isDefault: true },
  { kind: "stablecoin", entityId: "pcus_1", accountId: "acc_usdt_base", currency: "USDT", network: "Base", label: "USDT · Base", available: "3400.00", isDefault: false },
  { kind: "fiat", entityId: "pcus_1", accountId: "acc_kes", currency: "KES", network: null, label: "KES account", available: "1250000", isDefault: false },
];

/** Paste these into "Paste rows" (two rows need a fix). Shown in the story description. */
const SAMPLE_ROWS = [
  "name,phone,country,network,amount,currency",
  "Jane Wanjiru,+254711111111,KE,M-Pesa,1500,KES",
  "Peter Otieno,+254722222222,,Airtel,1200,KES",
  "Ama Mensah,+233241111111,GH,MTN,300,GHS",
  "Sarah Nakato,+256771111111,UG,MTN,90000,UGX",
  "Musa Bello,+2348031111111,NG,,25000,NGN",
].join("\n");

function Fake({ options, children }: { options?: FakeOptions; children: React.ReactNode }) {
  // Installed before the first render so the screen's first fetch is faked.
  const [restore] = React.useState(() => installFakeMboka(options));
  React.useEffect(() => restore, [restore]);
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Whole flow against a fake Mboka: paste rows, fix, price, send, follow, receipts. */
export const SendToMany: Story = {
  parameters: { docs: { description: { story: `Paste:\n\n\`\`\`\n${SAMPLE_ROWS}\n\`\`\`` } } },
  render: () => (
    <Fake options={{ failNames: ["Sarah Nakato"] }}>
      <PayoutsScreen sources={SOURCES} scopeId="story-biz" />
    </Fake>
  ),
};

/** Stellar path with the catalog down: totals can't be estimated. */
export const UnpricedPreview: Story = {
  render: () => (
    <Fake options={{ unpriced: true }}>
      <PayoutsScreen sources={SOURCES} scopeId="story-biz-unpriced" startOpen />
    </Fake>
  ),
};

/** The account can't cover the payment. */
export const Shortfall: Story = {
  render: () => (
    <Fake options={{ balances: { acc_usdc: 5 } }}>
      <PayoutsScreen sources={SOURCES} scopeId="story-biz-short" startOpen />
    </Fake>
  ),
};

export const NoAccounts: Story = {
  render: () => (
    <Fake>
      <PayoutsScreen sources={[]} scopeId="story-biz-none" />
    </Fake>
  ),
};
