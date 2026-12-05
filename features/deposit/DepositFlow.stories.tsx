import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import type { PaymentRequest } from "@/lib/services/paymentRequests";
import DepositFlow from "./DepositFlow";
import { baseProps, reviewProps } from "./DepositFlow.fixtures";
import type { DepositFlowProps } from "./types";

const meta = { title: "Features/Add money flow" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const Flow = (p: DepositFlowProps) => (
  <QueryClientProvider client={client}>
    <DepositFlow {...p} />
  </QueryClientProvider>
);

const cad = { id: "cad-1", entityId: "e1", label: "CAD account", balanceText: "40.00 CAD" };
const bankPicked = baseProps().railGroups.map((g) => ({
  ...g,
  providers: g.providers.map((p) => ({ ...p, selected: g.type === "bank" })),
}));

const usd = {
  id: "usd-1",
  currency: "USD",
  label: "USD account",
  balanceText: "2,000.00 USD",
  sections: [
    {
      title: "Domestic transfer (ACH/wire)",
      rows: [
        { label: "Account number", value: "123456789", copyValue: "123456789" },
        { label: "Routing number", value: "021000021", copyValue: "021000021" },
      ],
    },
    {
      title: "International wire",
      rows: [
        { label: "Account number", value: "123456789", copyValue: "123456789" },
        { label: "SWIFT/BIC", value: "CHASUS33", copyValue: "CHASUS33" },
      ],
    },
    { title: "Mboka transfer", rows: [{ label: "Mboka number", value: "MBK-778", copyValue: "MBK-778" }] },
  ],
  disclaimer: "Include MBK-778 in the payment reference when sending funds.",
  convertFund: true,
};
const eur = { ...usd, id: "eur-1", currency: "EUR", label: "EUR account", openBanking: true };

/** Click through: account → method → country → provider. Pick USD account for its details. */
export const Steps: Story = { render: () => <Flow {...baseProps({ interacAccounts: [cad], fiatAccounts: [usd, eur] })} /> };

/** Fund pressed inside a EUR account: bank details, mobile money, African bank, open banking. */
export const FromInsideAFiatAccount: Story = {
  render: () => <Flow {...baseProps({ fiatAccounts: [usd, eur], fiatLockedAccountId: "eur-1" })} />,
};

export const FromInsideAnAccount: Story = { render: () => <Flow {...baseProps({ walletLocked: true })} /> };

export const HowMuch: Story = {
  render: () => <Flow {...baseProps({ walletLocked: true, stepIs2: true, phone: "712345678", amount: "13000" })} />,
};

export const CheckAndPay: Story = {
  render: () => <Flow {...reviewProps({ quoteExpiresAt: new Date(Date.now() + 42_000).toISOString() })} />,
};

export const CheckYourPhone: Story = {
  render: () => <Flow {...reviewProps({ stepIs3: false, done: true, outcome: "processing" })} />,
};

export const Received: Story = {
  render: () => <Flow {...reviewProps({ stepIs3: false, done: true, outcome: "received" })} />,
};

export const NotCompleted: Story = {
  render: () => (
    <Flow
      {...reviewProps({
        stepIs3: false,
        done: true,
        outcome: "failed",
        failureMessage: "The request was cancelled on the phone.",
        retry: () => {},
      })}
    />
  ),
};

export const BankDetails: Story = {
  render: () => (
    <Flow
      {...reviewProps({
        stepIs3: false,
        done: true,
        providerLabel: "KCB Bank",
        railGroups: bankPicked,
        bankLines: [
          { k: "Bank", v: "Equity Bank" },
          { k: "Account name", v: "Element Pay Ltd" },
          { k: "Account number", v: "0123456789" },
          { k: "Reference", v: "EP-4821" },
        ],
      })}
    />
  ),
};

export const UsdcOnBase: Story = {
  render: () => <Flow {...baseProps({ walletLocked: true, group: "crypto", stepIs2: true })} />,
};

/** More networks than fit: the list gets a search box and scrolls in its own card. */
export const ManyNetworks: Story = {
  render: () => (
    <Flow
      {...baseProps({
        walletLocked: true,
        networks: ["Stellar", "Base", "Polygon", "Ethereum", "Arbitrum", "Avalanche", "Optimism", "Solana"].map((label) => ({
          key: label.toLowerCase(),
          label,
          selected: label === "Base",
          select: () => {},
        })),
      })}
    />
  ),
};

export const UsdcOnStellar: Story = {
  render: () => (
    <Flow
      {...baseProps({
        walletLocked: true,
        group: "crypto",
        stepIs2: true,
        networkKey: "stellar",
        networkLabel: "Stellar",
        address: "GDX4ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOP7QPL",
      })}
    />
  ),
};

/** Query client with the Interac history already loaded, so the story needs no API. */
function interacClient(history: PaymentRequest[]) {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  c.setQueryData([QK.paymentRequests, "e1", "cad-1", 5], history);
  return c;
}

const interacProps = () =>
  baseProps({
    interacAccounts: [cad],
    interacLockedAccountId: "cad-1",
    interacPayerName: "Acme Ltd",
    interacDefaultEmail: "ops@acme.test",
  });

export const Interac: Story = {
  render: () => (
    <QueryClientProvider client={interacClient([])}>
      <DepositFlow {...interacProps()} />
    </QueryClientProvider>
  ),
};

const request = (id: string, status: string, amount: string, email: string): PaymentRequest => ({
  id,
  entity_id: "e1",
  account_id: "cad-1",
  method: "interac",
  status,
  amount,
  currency: "CAD",
  payer: { email },
});

export const InteracWithHistory: Story = {
  render: () => (
    <QueryClientProvider
      client={interacClient([
        request("3", "awaiting_payer", "1250.00", "ap@northwind.test"),
        request("2", "settled", "400.00", "ops@acme.test"),
        request("1", "expired", "75.50", "late@payer.test"),
      ])}
    >
      <DepositFlow {...interacProps()} />
    </QueryClientProvider>
  ),
};
