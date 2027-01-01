import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as React from "react";
import type { RecipientPermissions } from "@/lib/services/recipients";
import { installFakeRecipients, type FakeRecipientOptions } from "./fakeMboka";
import RecipientsScreen from "./RecipientsScreen";

const meta = { title: "Features/Recipients" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const OWNER: RecipientPermissions = { canAdd: true, canManage: true, canSend: true };
const MEMBER: RecipientPermissions = { canAdd: true, canManage: false, canSend: true };
const VIEWER: RecipientPermissions = { canAdd: false, canManage: false, canSend: false };

function Fake({ options, children }: { options?: FakeRecipientOptions; children: React.ReactNode }) {
  const [restore] = React.useState(() => installFakeRecipients(options));
  React.useEffect(() => restore, [restore]);
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Owner: list, drawer, add (try account ending 4417 for a duplicate, 201 for a blocked one), block, delete + Undo. */
export const Owner: Story = {
  render: () => (
    <Fake>
      <RecipientsScreen permissions={OWNER} onSendMoney={() => {}} onViewTransactions={() => {}} />
    </Fake>
  ),
};

/** Unblock and Replace ask for a 2FA code (any 6 digits). */
export const OwnerWith2FA: Story = {
  render: () => (
    <Fake options={{ mfa: true }}>
      <RecipientsScreen permissions={OWNER} onSendMoney={() => {}} />
    </Fake>
  ),
};

/** Finance or operator: can add recipients and methods; edit, block and delete are hidden. */
export const Member: Story = {
  render: () => (
    <Fake>
      <RecipientsScreen permissions={MEMBER} onSendMoney={() => {}} />
    </Fake>
  ),
};

export const Viewer: Story = {
  render: () => (
    <Fake>
      <RecipientsScreen permissions={VIEWER} />
    </Fake>
  ),
};

export const Empty: Story = {
  render: () => (
    <Fake options={{ empty: true }}>
      <RecipientsScreen permissions={OWNER} />
    </Fake>
  ),
};

export const ListError: Story = {
  render: () => (
    <Fake options={{ failList: true }}>
      <RecipientsScreen permissions={OWNER} />
    </Fake>
  ),
};

/** 390px: rows collapse to name, methods and last payment; the drawer becomes a bottom sheet. */
export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
  render: () => (
    <Fake>
      <RecipientsScreen permissions={OWNER} onSendMoney={() => {}} />
    </Fake>
  ),
};
