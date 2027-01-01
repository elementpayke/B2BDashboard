import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import BankDetailsOffer from "./BankDetailsOffer";

const meta = { title: "Features/Bank details offer" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** The offer sits inside the account's balance card, so frame it on a panel. */
const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-3xl bg-background p-4 desktop:p-6">
    <div className="rounded-2xl border border-border bg-card p-5">{children}</div>
  </div>
);

/** A new USD account: open, with its Mboka number, no bank details yet. */
export const Default: Story = {
  render: () => (
    <Frame>
      <BankDetailsOffer currency="USD" mbokaNumber="8800112233" onGenerate={async () => true} onCheck={async () => true} />
    </Frame>
  ),
};

/** The request went through but the bank hasn't issued the details yet. */
export const RequestedNotReady: Story = {
  render: () => (
    <Frame>
      <BankDetailsOffer
        currency="USD"
        mbokaNumber="8800112233"
        onGenerate={async () => {
          await wait(600);
          return false;
        }}
        onCheck={async () => {
          await wait(600);
          return false;
        }}
      />
    </Frame>
  ),
};

/** The request failed: the message from the backend is shown as it is. */
export const RequestFails: Story = {
  render: () => (
    <Frame>
      <BankDetailsOffer
        currency="USD"
        mbokaNumber="8800112233"
        onGenerate={async () => {
          await wait(300);
          throw new Error("Bank details were requested a moment ago. Try again shortly.");
        }}
        onCheck={async () => false}
      />
    </Frame>
  ),
};

/** Not yet at the bank partner: no Mboka number to show. */
export const WithoutMbokaNumber: Story = {
  render: () => (
    <Frame>
      <BankDetailsOffer currency="KES" onGenerate={async () => false} onCheck={async () => false} />
    </Frame>
  ),
};

export const Dark: Story = {
  globals: { theme: "dark" },
  render: () => (
    <Frame>
      <BankDetailsOffer currency="USD" mbokaNumber="8800112233" onGenerate={async () => true} onCheck={async () => true} />
    </Frame>
  ),
};
