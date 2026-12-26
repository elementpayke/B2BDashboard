import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as React from "react";
import type { LinkAccount } from "@/lib/services/paymentLinks";
import { installFakePaymentLinks, type FakeLinkOptions } from "./fakeMboka";
import PaymentLinksScreen from "./PaymentLinksScreen";
import PayPage from "./PayPage";

const meta = { title: "Features/Payment links" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const ACCOUNTS: LinkAccount[] = [
  { entityId: "pcus_1", accountId: "acct_eur", currency: "EUR", label: "EUR account", eligible: true, flagUrl: "https://flagcdn.com/w40/eu.png" },
  { entityId: "pcus_1", accountId: "acct_gbp", currency: "GBP", label: "GBP account", eligible: true, flagUrl: "https://flagcdn.com/w40/gb.png" },
  { entityId: "pcus_1", accountId: "acct_cad", currency: "CAD", label: "CAD account", eligible: true, flagUrl: "https://flagcdn.com/w40/ca.png" },
  { entityId: "pcus_1", accountId: "acct_usd", currency: "USD", label: "USD account", eligible: false, reason: "Payment links take CAD, EUR or GBP", flagUrl: "https://flagcdn.com/w40/us.png" },
  { entityId: "pcus_1", accountId: "acct_usdc", currency: "USDC", label: "USDC · Stellar", eligible: false, reason: "Payment links take CAD, EUR or GBP", network: "Stellar" },
];

function Fake({ options, children }: { options?: FakeLinkOptions; children: React.ReactNode }) {
  const [restore] = React.useState(() => installFakePaymentLinks(options));
  React.useEffect(() => restore, [restore]);
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Business view: list, create, open a link to see payments, pause it. */
export const Links: Story = {
  render: () => (
    <Fake>
      <PaymentLinksScreen accounts={ACCOUNTS} />
    </Fake>
  ),
};

export const NoLinksYet: Story = {
  render: () => (
    <Fake options={{ empty: true }}>
      <PaymentLinksScreen accounts={ACCOUNTS} />
    </Fake>
  ),
};

export const NoEligibleAccount: Story = {
  render: () => (
    <Fake>
      <PaymentLinksScreen accounts={[]} />
    </Fake>
  ),
};

export const ListError: Story = {
  render: () => (
    <Fake options={{ failList: true }}>
      <PaymentLinksScreen accounts={ACCOUNTS} />
    </Fake>
  ),
};

/** Public checkout a payer sees (EUR: bank country picker). */
export const PayByBank: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake>
      <PayPage linkId="pl_H2nKc8pXw5TfGq1VbM7eRz0" navigate={() => undefined} />
    </Fake>
  ),
};

export const PayByInterac: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake options={{ publicLink: { currency: "CAD", methods: ["interac"], amount: "2400.00", title: "Monthly retainer" } }}>
      <PayPage linkId="pl_H2nKc8pXw5TfGq1VbM7eRz0" />
    </Fake>
  ),
};

export const WaitingForBank: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake options={{ paymentStatus: "pending" }}>
      <PayPage linkId="pl_H2nKc8pXw5TfGq1VbM7eRz0" paymentId="plp_story000000000000000000" />
    </Fake>
  ),
};

export const Paid: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake options={{ paymentStatus: "paid" }}>
      <PayPage linkId="pl_H2nKc8pXw5TfGq1VbM7eRz0" paymentId="plp_story000000000000000000" />
    </Fake>
  ),
};

export const Failed: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake options={{ paymentStatus: "failed" }}>
      <PayPage linkId="pl_H2nKc8pXw5TfGq1VbM7eRz0" paymentId="plp_story000000000000000000" />
    </Fake>
  ),
};

export const LinkPaused: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake options={{ publicLink: { status: "paused" } }}>
      <PayPage linkId="pl_H2nKc8pXw5TfGq1VbM7eRz0" />
    </Fake>
  ),
};

export const LinkNotFound: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake options={{ publicError: "This payment link doesn't exist." }}>
      <PayPage linkId="pl_H2nKc8pXw5TfGq1VbM7eRz0" />
    </Fake>
  ),
};
