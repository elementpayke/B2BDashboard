import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ApiRequestError } from "@/lib/apiClient";
import { AccountFeesView } from "./AccountFeesScreen";
import { BILLING, EMPTY_BILLING } from "./fixtures";

const meta = {
  title: "Features/Account fees",
  component: AccountFeesView,
} satisfies Meta<typeof AccountFeesView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** This month's monthly maintenance fee per account, with totals per currency. */
export const ThisMonth: Story = { args: { status: "ready", data: BILLING } };
export const Empty: Story = { args: { status: "ready", data: EMPTY_BILLING } };
export const Loading: Story = { args: { status: "loading" } };
export const Unavailable: Story = {
  args: {
    status: "error",
    error: new ApiRequestError("Account fees are unavailable.", 502, { code: "account_fees_unavailable" }),
    onRetry: () => {},
  },
};
