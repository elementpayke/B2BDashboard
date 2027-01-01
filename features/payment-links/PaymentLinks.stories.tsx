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
  { entityId: "pcus_1", accountId: "acct_usd", currency: "USD", label: "USD account", eligible: true, flagUrl: "https://flagcdn.com/w40/us.png" },
  { entityId: "pcus_1", accountId: "acct_kes", currency: "KES", label: "KES account", eligible: true, flagUrl: "https://flagcdn.com/w40/ke.png" },
  { entityId: "pcus_1", accountId: "acct_usdc", currency: "USDC", label: "USDC · Stellar", eligible: true, network: "Stellar" },
  {
    entityId: "pcus_1",
    accountId: "acct_tzs",
    currency: "TZS",
    label: "TZS account",
    eligible: false,
    reason: "This TZS account isn’t ready to receive yet",
    flagUrl: "https://flagcdn.com/w40/tz.png",
  },
];

const LINK_ID = "pl_H2nKc8pXw5TfGq1VbM7eRz0";
const PAYMENT_ID = "plp_story000000000000000000";
const CAD = { currency: "CAD", amount: "140.00", title: "Workshop seat", description: "Saturday 16 January, 10:00" };
/** A CAD link that Kenyan and US payers can also pay, each with their own methods. */
const CAD_KES_USD = {
  ...CAD,
  methods: ["interac", "bank_transfer"],
  allow_cross_currency: true,
  pay_currencies: ["KES", "USD"],
  pay_options: [
    { country_code: "CA", currency: "CAD", methods: ["interac", "bank_transfer"] },
    { country_code: "KE", currency: "KES", methods: ["momo", "mpesa", "bank_transfer"] },
    { country_code: "US", currency: "USD", methods: ["bank_transfer"] },
  ],
};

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

const pay = (options: FakeLinkOptions | undefined, props: Partial<React.ComponentProps<typeof PayPage>> = {}): Story => ({
  parameters: { layout: "fullscreen" },
  render: () => (
    <Fake options={options}>
      <PayPage linkId={LINK_ID} navigate={() => undefined} {...props} />
    </Fake>
  ),
});

/** Public pay page. EUR: pay by bank, Germany by default, any EUR bank country on Change. */
export const PayByBank: Story = pay(undefined);

/** The payer's own country is picked for them; Change lists the others. */
export const PayCountryPicked: Story = pay({ publicLink: CAD_KES_USD }, { detectedCountry: "CA" });

/** Paying a CAD link from Kenya: only M-Pesa, the amount in KES and the rate held. */
export const PayFromAnotherCountry: Story = pay({ publicLink: CAD_KES_USD }, { detectedCountry: "KE" });

/** We can't tell where they are and the currencies differ, so they pick first. */
export const PayChooseCountryFirst: Story = pay({ publicLink: CAD_KES_USD }, { detectedCountry: null });

export const PayByInterac: Story = pay({ publicLink: { ...CAD, methods: ["interac"] } });

/** Mobile money asks for a name and a phone number, never an email. */
export const PayByMpesaCustomerChooses: Story = pay({
  publicLink: {
    currency: "KES",
    title: "Catering deposit",
    description: null,
    amount: "0.00",
    amount_mode: "open",
    min_amount: "500.00",
    max_amount: "150000.00",
    methods: ["mpesa", "momo", "bank_transfer"],
  },
});

export const PayWithCrypto: Story = pay({
  publicLink: { currency: "USDC", title: "Design sprint", description: null, amount: "500.00", methods: ["crypto", "bank_transfer"] },
});

/** Customer picks the amount and pays a USD link from Kenya: type in KES or USD, rate and totals as they type. */
export const PayOpenAmountFromKenya: Story = pay(
  {
    publicLink: {
      currency: "USD",
      title: "Kenya order",
      description: null,
      amount: "0.00",
      amount_mode: "open",
      min_amount: "5.00",
      max_amount: "5000.00",
      methods: ["bank_transfer"],
      allow_cross_currency: true,
      pay_currencies: ["KES"],
      pay_options: [
        { country_code: "US", currency: "USD", methods: ["bank_transfer"] },
        { country_code: "KE", currency: "KES", methods: ["momo", "mpesa", "bank_transfer"] },
        { country_code: "TZ", currency: "TZS", methods: ["momo"] },
      ],
    },
  },
  { detectedCountry: "KE" },
);

/** A USDT link a payer in Uganda or Nigeria pays by mobile money: network and number, ID check, exact amount. */
const USDT_AFRICA = {
  currency: "USDT",
  title: "Design sprint",
  description: null,
  amount: "500.00",
  methods: ["bank_transfer", "momo_collect", "bank_collect"],
  pay_options: [
    { country_code: null, currency: "USDT", methods: ["bank_transfer"] },
    { country_code: "UG", currency: "UGX", methods: ["momo_collect", "bank_collect"] },
    { country_code: "NG", currency: "NGN", methods: ["momo_collect", "bank_collect"] },
    { country_code: "CI", currency: "XOF", methods: ["momo_collect", "bank_collect"] },
    { country_code: "ZA", currency: "ZAR", methods: ["momo_collect", "bank_collect"] },
  ],
};

export const PayFromUgandaByMobileMoney: Story = pay({ publicLink: USDT_AFRICA }, { detectedCountry: "UG" });

/** Nigeria also asks for a BVN on the ID step. */
export const PayFromNigeriaByMobileMoney: Story = pay({ publicLink: USDT_AFRICA }, { detectedCountry: "NG" });

export const WaitingForBank: Story = pay({ paymentStatus: "pending" }, { paymentId: PAYMENT_ID });

export const WaitingForInterac: Story = pay(
  { paymentStatus: "pending", paymentMethod: "interac", publicLink: { ...CAD, methods: ["interac"] } },
  { paymentId: PAYMENT_ID },
);

export const WaitingForPhone: Story = pay(
  { paymentStatus: "pending", paymentMethod: "mpesa", publicLink: { currency: "KES", methods: ["mpesa"], amount: "2500.00" } },
  { paymentId: PAYMENT_ID },
);

export const BankTransferDetails: Story = pay(
  { paymentStatus: "pending", paymentMethod: "bank_transfer", publicLink: { ...CAD, methods: ["bank_transfer"] } },
  { paymentId: PAYMENT_ID },
);

export const Paid: Story = pay({ paymentStatus: "paid" }, { paymentId: PAYMENT_ID });

export const Failed: Story = pay({ paymentStatus: "failed" }, { paymentId: PAYMENT_ID });

export const FailedWrongPin: Story = pay(
  { paymentStatus: "failed", paymentMethod: "mpesa", failureReason: "wrong_pin", publicLink: { currency: "KES", methods: ["mpesa"], amount: "2500.00" } },
  { paymentId: PAYMENT_ID },
);

export const FailedDeclinedAtBank: Story = pay({ paymentStatus: "failed", failureReason: "declined" }, { paymentId: PAYMENT_ID });

export const PaymentTimedOut: Story = pay({ paymentStatus: "expired", paymentMethod: "interac" }, { paymentId: PAYMENT_ID });

export const LinkPaused: Story = pay({ publicLink: { status: "paused" } });

export const LinkExpired: Story = pay({ publicLink: { status: "expired" } });

export const LinkAlreadyPaid: Story = pay({ publicLink: { status: "paid" } });

export const LinkNotFound: Story = pay({ publicError: "This payment link doesn't exist." });
