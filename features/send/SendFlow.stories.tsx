import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import SendFlow from "./SendFlow";
import { baseProps, cryptoProps } from "./SendFlow.fixtures";
import type { SavedRecipient } from "./types";

const meta = { title: "Features/Send flow" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const stamp = "2026-11-20T14:05:00Z";
const saved: SavedRecipient[] = [
  {
    id: "r1",
    businessId: 1,
    label: "Jane Mukami",
    accountNumber: "1234567890",
    railType: "bank",
    countryCode: "KE",
    currency: "KES",
    provider: "KCB Bank",
    createdAt: stamp,
    updatedAt: stamp,
  },
  {
    id: "r2",
    businessId: 1,
    label: "Kito Logistics",
    accountNumber: "0x9b44c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8",
    railType: "crypto",
    network: "Base",
    createdAt: stamp,
    updatedAt: stamp,
  },
];

const review = { sendStepIs1: false, sendStepIs3: true };
const done = { ...review, sendNotDone: false, sendDone: true, sendOrderId: "4821", sendUpdatedAt: stamp };

/** Click through the steps: method → country → bank → account → amount. */
export const Steps: Story = {
  render: () => (
    <SendFlow {...baseProps({ savedRecipients: saved, sendAmountEquivalent: "≈ 64,600.00 KES", sendIndicativeRateLine: "1 USD = 129.20 KES", sendMaxAmount: "900.00", onMaxSendAmount: () => {} })} />
  ),
};

export const Stablecoin: Story = { render: () => <SendFlow {...cryptoProps()} /> };

export const CheckAndSend: Story = { render: () => <SendFlow {...baseProps(review)} /> };

export const Sending: Story = { render: () => <SendFlow {...baseProps({ ...review, sendAccepting: true })} /> };

export const OnItsWay: Story = { render: () => <SendFlow {...baseProps(done)} /> };

export const Delivered: Story = {
  render: () => <SendFlow {...baseProps({ ...done, sendOutcome: "delivered" })} />,
};

export const Failed: Story = {
  render: () => <SendFlow {...baseProps({ ...done, sendOutcome: "failed", onContactSupport: () => {} })} />,
};

export const Refunded: Story = {
  render: () => <SendFlow {...baseProps({ ...done, sendOutcome: "refunded", onContactSupport: () => {} })} />,
};

/** A mobile-money payout on its way: the number as typed and the M-Pesa mark on its step. */
export const OnItsWayMobileMoney: Story = {
  render: () => (
    <SendFlow
      {...baseProps({
        ...done,
        sendIsMobileRail: true,
        sendProviderOptions: ["M-Pesa"],
        sendRecipient: "0712 345 412",
        sendRecipientName: "Joe Mwangi",
        sendQuoteRateText: "128.90 KES",
        sendTotalDebitText: "1.00 USDT",
      })}
    />
  ),
};

const china = {
  sendCountryChips: [{ idx: 0, name: "China", code: "CNY", flagUrl: "https://flagcdn.com/w40/cn.png" }],
  sendDestinationSummary: "China · Bank",
  sendCountryName: "China",
  sendCountryFlagUrl: "https://flagcdn.com/w40/cn.png",
  sendCurrencyCode: "CNY",
  sendCurrencyName: "Chinese Yuan",
  sendProviderIsRail: true,
  sendProviderOptions: ["China bank transfer", "Alipay", "SWIFT"],
  sendRecipientName: "Shenzhen Supplier Co Ltd",
  sendRecipient: "6222020200112233445",
  sendArrivalText: "Usually arrives in 1–3 business days",
  sendRefundWalletOptions: [
    { value: "cny1", label: "CNY Balance · Available 0.00 CNY" },
    { value: "usd1", label: "USD Balance · Available 5,000.00 USD · converted to CNY" },
  ],
  sendRefundWalletId: "usd1",
  sendExtraFields: [
    { key: "swift_bic", label: "SWIFT / BIC", placeholder: "e.g. CHASUS33", lead: true, value: "ICBKCNBJ" },
    { key: "bank_name", label: "Bank name", value: "ICBC" },
    {
      key: "identification_type",
      label: "Recipient ID type",
      value: "L",
      options: [
        { value: "L", label: "Business licence (company)" },
        { value: "P", label: "Passport" },
        { value: "N", label: "National ID card" },
        { value: "D", label: "Driving licence" },
        { value: "T", label: "Tax ID" },
      ],
    },
    {
      key: "identification_number",
      label: "Recipient ID number",
      hint: "Exactly as printed on their ID or business licence",
      value: "",
    },
    {
      key: "identification_issuing_country",
      label: "ID issuing country",
      hint: "The country that issued the ID",
      value: "CN",
      options: [
        { value: "CN", label: "China" },
        { value: "HK", label: "Hong Kong" },
      ],
    },
  ],
};

/** Paying a supplier in China: rail choice, ID details, paying CNY from USD. */
export const ChinaSupplier: Story = { render: () => <SendFlow {...baseProps(china)} /> };

/** Alipay takes an email or mobile number in the account box. */
export const ChinaAlipay: Story = {
  render: () => (
    <SendFlow
      {...baseProps({
        ...china,
        sendProviderIdx: 1,
        sendArrivalText: "Usually arrives the same day",
        sendRecipientLabel: "Alipay email or mobile number",
        sendRecipientPlaceholder: "name@example.com or +86…",
        sendRecipientHint:
          "Use the email or mobile number on the recipient’s Alipay account. Mobile numbers need the country code.",
        sendRecipient: "li.wei@example.com",
        sendRecipientName: "Li Wei",
        sendExtraFields: china.sendExtraFields.slice(2).map((f) =>
          f.key === "identification_type" ? { ...f, value: "P" } : f,
        ),
      })}
    />
  ),
};
