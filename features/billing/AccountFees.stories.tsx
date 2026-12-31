import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ApiRequestError } from "@/lib/apiClient";
import { AccountFeesView } from "./AccountFeesScreen";
import { DRY_RUN_BILLING, EMPTY_BILLING, LIVE_BILLING, NOT_BILLED, OFF_BILLING, PAST_DUE_BILLING } from "./fixtures";

const meta = {
  title: "Features/Account fees",
  component: AccountFeesView,
} satisfies Meta<typeof AccountFeesView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Live billing: this month's estimate and past months (expand a month for its lines). */
export const Live: Story = { args: { status: "ready", data: LIVE_BILLING } };
export const PastDue: Story = { args: { status: "ready", data: PAST_DUE_BILLING } };
export const DryRun: Story = { args: { status: "ready", data: DRY_RUN_BILLING } };
export const BillingOff: Story = { args: { status: "ready", data: OFF_BILLING } };
export const NotBilled: Story = { args: { status: "ready", data: NOT_BILLED } };
export const Empty: Story = { args: { status: "ready", data: EMPTY_BILLING } };
export const Loading: Story = { args: { status: "loading" } };
export const Unavailable: Story = {
  args: {
    status: "error",
    error: new ApiRequestError("Account fees are unavailable.", 502, { code: "account_fees_unavailable" }),
    onRetry: () => {},
  },
};
