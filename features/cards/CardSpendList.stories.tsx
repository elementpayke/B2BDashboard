import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { merchantDisplayName } from "@/lib/services/cardTransactions";
import CardSpendList, { type CardSpendItem } from "@/components/cards/CardSpendList";

const meta = { title: "Cards/CardSpendList" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const settled = { statusLabel: "Settled", statusColor: "var(--indigo-text)", statusSoft: "var(--indigo-tint)" };
const failed = { statusLabel: "Failed", statusColor: "var(--red)", statusSoft: "var(--red-tint)" };

// Real logos and categories from production's merchant_brands cache
// (Context.dev / brand.dev CDN). Vercel isn't cached yet, so it shows the
// fallback initial — exactly what the live list does today.
const LOGO = {
  digitalocean: "https://media.brand.dev/a3dcb90f-ad20-4c3a-aab9-2d41620faa41.svg",
  cursor: "https://media.brand.dev/b7fa8f6d-ad44-4181-af21-8807bf6f1f03.svg",
  openai: "https://media.brand.dev/e0f040d0-7e9a-4d61-9a63-9aa2b0241b87.svg",
  x: "https://media.brand.dev/1211fcef-752f-4f4c-bbad-700f143a8c99.png",
};

const items: CardSpendItem[] = [
  {
    id: "1",
    merchant: "DigitalOcean",
    merchantLogoUrl: LOGO.digitalocean,
    category: "Technology",
    meta: "Today · 01:04 PM",
    cardLast4: "···· 1204",
    amount: "-$83.86",
    ...settled,
  },
  {
    id: "2",
    merchant: "Cursor",
    merchantLogoUrl: LOGO.cursor,
    category: "Technology",
    meta: "Today · 09:14 AM",
    cardLast4: "···· 4559",
    amount: "-$62.46",
    ...settled,
  },
  {
    id: "3",
    merchant: "OpenAI",
    merchantLogoUrl: LOGO.openai,
    category: "Technology",
    meta: "Yesterday · 11:02 AM",
    cardLast4: "···· 4559",
    amount: "-$20.00",
    ...settled,
  },
  {
    // Not enriched yet: clean name from the descriptor, its own initial.
    id: "4",
    merchant: merchantDisplayName("Payment to VERCEL INC. for 78.85 USD") ?? "",
    meta: "Yesterday · 09:15 PM",
    cardLast4: "···· 1204",
    amount: "-$78.85",
    ...failed,
  },
  {
    id: "5",
    merchant: "X",
    merchantLogoUrl: LOGO.x,
    category: "News & Media",
    meta: "Dec 10 · 03:08 PM",
    cardLast4: "···· 4559",
    amount: "-$4.98",
    ...settled,
  },
];

export const WithLogosAndFallbacks: Story = {
  render: () => <CardSpendList items={items} onViewAll={() => {}} />,
};

export const Empty: Story = {
  render: () => <CardSpendList items={[]} emptyLabel="No card spend yet." />,
};
