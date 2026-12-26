import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import BankDetailsOffer from "@/features/deposit/BankDetailsOffer";
import AccountDetailScreen from "./AccountDetailScreen";

const meta = { title: "Screens/Account detail" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A pending USD account: open, with the bank-details offer under the balance. */
export const PendingWithBankDetailsOffer: Story = {
  render: () => (
    <div className="mx-auto max-w-3xl bg-background p-4 desktop:p-6">
      <AccountDetailScreen
        name="cards"
        currency="USD"
        flagUrl="https://flagcdn.com/w40/us.png"
        railLabel="IBAN · SWIFT"
        statusLabel="Open — no bank details yet"
        statusColor="var(--amber)"
        statusSoft="var(--amber-tint)"
        balance="0.00"
        balanceSub="Available balance"
        summaryLines={[{ k: "Monthly fee", v: "2.00 USD/month" }]}
        recent={[]}
        onBack={() => {}}
        onOpenDetails={() => {}}
        onFund={() => {}}
        onSend={() => {}}
        onViewAllTx={() => {}}
        onMove={() => {}}
        canSend={false}
        canFund={false}
        sendDisabledReason="Sending out needs bank details. You can move money between your accounts from More."
        fundDisabledReason="This account has no bank details yet. Move money in from another account (More), or generate the bank details below."
        notice={
          <BankDetailsOffer
            currency="USD"
            mbokaNumber="8800112233"
            onGenerate={async () => {
              await wait(600);
              return false;
            }}
            onCheck={async () => false}
          />
        }
      />
    </div>
  ),
};
