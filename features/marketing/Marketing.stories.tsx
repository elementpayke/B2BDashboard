import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { EmptyState } from "@/components/ui/EmptyState";
import { LANDING_FAQ } from "./content/faq";
import { ACCOUNT_CURRENCIES } from "./content/accounts";
import { FaqSection } from "./FaqSection";
import { BulletCard, LinkGrid, PageIntro, Section } from "./PageParts";

const meta = { title: "Features/Marketing" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const usd = ACCOUNT_CURRENCIES[0];

/** Landing FAQ (first answer open). Check dark via the toolbar. */
export const Faq: Story = {
  render: () => <FaqSection entries={LANDING_FAQ} />,
};

/** Account page body: intro with quick answer, feature cards, related links. */
export const AccountPage: Story = {
  render: () => (
    <div data-slot="story">
      <PageIntro
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Accounts", path: "/accounts" },
          { name: "USD account", path: "/accounts/usd" },
        ]}
        eyebrow="USD · US dollar"
        title={usd.title}
        quickAnswer={usd.quickAnswer}
        intro={usd.availability}
      />
      <Section title="What you can do with a USD account">
        <div className="grid gap-4 desktop:grid-cols-2">
          <BulletCard title="Get paid" items={usd.receive} />
          <BulletCard title="Use the money" items={usd.use} />
        </div>
      </Section>
      <Section title="Other accounts">
        <LinkGrid links={ACCOUNT_CURRENCIES.slice(1).map((a) => ({ label: `${a.code} account`, href: `/accounts/${a.slug}`, detail: a.name }))} />
      </Section>
    </div>
  ),
};

/** Payouts index when live coverage can't be read (fail closed). */
export const PayoutsCoverageError: Story = {
  render: () => (
    <Section title="Countries">
      <EmptyState
        tone="error"
        title="Coverage list unavailable"
        description="We couldn't load live payout coverage just now. Please try again shortly."
      />
    </Section>
  ),
};
