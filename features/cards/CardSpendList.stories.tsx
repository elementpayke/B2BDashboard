import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { merchantDisplayName } from "@/lib/services/cardTransactions";
import CardSpendList, { type CardSpendItem } from "@/components/cards/CardSpendList";

const meta = { title: "Cards/CardSpendList" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const settled = { statusLabel: "Settled", statusColor: "var(--indigo-text)", statusSoft: "var(--indigo-tint)" };
const failed = { statusLabel: "Failed", statusColor: "var(--red)", statusSoft: "var(--red-tint)" };

// Inline SVG marks so the story renders offline (real rows use the brand CDN).
const mark = (bg: string, fg: string, letter: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="${bg}"/><text x="20" y="27" font-family="Arial" font-weight="700" font-size="18" text-anchor="middle" fill="${fg}">${letter}</text></svg>`,
  )}`;

const items: CardSpendItem[] = [
  {
    id: "1",
    merchant: "DigitalOcean",
    merchantLogoUrl: mark("#0080FF", "#fff", "DO"),
    category: "Cloud hosting",
    meta: "Today · 01:04 PM",
    cardLast4: "···· 1204",
    amount: "-$83.86",
    ...settled,
  },
  {
    id: "2",
    merchant: "Cursor",
    merchantLogoUrl: mark("#111", "#fff", "C"),
    category: "Software",
    meta: "Today · 09:14 AM",
    cardLast4: "···· 4559",
    amount: "-$62.46",
    ...settled,
  },
  {
    // Not enriched yet: clean name from the descriptor, its own initial.
    id: "3",
    merchant: merchantDisplayName("Payment to VERCEL INC. for 78.85 USD") ?? "",
    meta: "Yesterday · 09:15 PM",
    cardLast4: "···· 1204",
    amount: "-$78.85",
    ...failed,
  },
  {
    id: "4",
    merchant: merchantDisplayName("ADDITIONAL CHARGE | Payment to X CORP. PAID FEATURES for 4.98 USD") ?? "",
    meta: "Dec 10 · 03:08 PM",
    cardLast4: "···· 4559",
    amount: "-$0.01",
    ...settled,
  },
];

export const WithLogosAndFallbacks: Story = {
  render: () => <CardSpendList items={items} onViewAll={() => {}} />,
};

export const Empty: Story = {
  render: () => <CardSpendList items={[]} emptyLabel="No card spend yet." />,
};
