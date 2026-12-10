import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ActivityItem } from "@/components/ui/ActivityList";
import TransactionsScreen from "./TransactionsScreen";

const rows: ActivityItem[] = [
  {
    id: "1",
    client: "Joseph Thuku",
    type: "Payout · M-Pesa",
    amount: "−12,890.00 KES",
    statusLabel: "Completed",
    statusColor: "var(--indigo-text)",
    statusSoft: "var(--indigo-tint)",
    dateLabel: "Dec 9, 14:15",
    feeLabel: "No fee",
    flagUrl: "https://flagcdn.com/w80/ke.png",
    openDetail: () => {},
  },
  {
    id: "2",
    client: "Acme Supplies Ltd",
    type: "Deposit · Bank transfer",
    amount: "+4,200.00 USD",
    statusLabel: "Pending",
    statusColor: "var(--amber)",
    statusSoft: "var(--amber-tint)",
    dateLabel: "Dec 9, 09:02",
    feeLabel: "1.50 USD",
    flagUrl: "https://flagcdn.com/w80/us.png",
    openDetail: () => {},
  },
  {
    id: "3",
    client: "USDC wallet · Stellar",
    type: "Conversion",
    amount: "−310.00 USDC",
    statusLabel: "Failed",
    statusColor: "var(--red)",
    statusSoft: "var(--red-tint)",
    dateLabel: "Dec 8, 18:40",
    feeLabel: "Not reported",
    openDetail: () => {},
  },
];

const meta = {
  title: "Features/Transactions",
  component: TransactionsScreen,
  args: {
    txFilters: [
      { key: "all", label: "All", select: () => {}, active: true },
      { key: "incoming", label: "Incoming", select: () => {}, active: false },
      { key: "outgoing", label: "Outgoing", select: () => {}, active: false },
      { key: "pending", label: "Pending", select: () => {}, active: false },
      { key: "failed", label: "Failed", select: () => {}, active: false },
    ],
    filteredTransactions: rows,
    emptyLabel: "No transactions match this filter",
    pageNumber: 1,
    pageCount: 4,
    total: 74,
    hasNext: true,
    hasPrev: false,
    onNextPage: () => {},
    onPrevPage: () => {},
    search: "",
    onSearchChange: () => {},
    currency: "all",
    currencyOptions: ["KES", "USD", "USDC"],
    onCurrencyChange: () => {},
    dateRange: "all",
    onDateRangeChange: () => {},
  },
} satisfies Meta<typeof TransactionsScreen>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Updating: Story = { args: { pageNumber: 2, hasPrev: true, isFetching: true } };

export const LatestFifty: Story = {
  args: { search: "KES", usesLatestFifty: true, filteredTransactions: rows.slice(0, 1) },
};

export const Empty: Story = { args: { filteredTransactions: [], total: 0, hasNext: false } };

export const Loading: Story = { args: { filteredTransactions: [], total: 0, hasNext: false, emptyLabel: "Loading…" } };

export const WithBatches: Story = {
  args: {
    batches: { view: "payments", onViewChange: () => {}, content: <p>Disbursement batches</p> },
  },
};
