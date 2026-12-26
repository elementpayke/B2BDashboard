import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import KybHomeBanner from "./KybHomeBanner";
import KybStatusPanel from "./KybStatusPanel";

const meta = {
  title: "Features/Business verification (KYB)/Status",
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const findings = {
  items: [
    { key: "proof_of_address", label: "Proof of business address", result: "fail" as const, reason: "The bill is from June. We need one from the last 3 months." },
    { key: "identity", label: "Photo ID · Brian Kamau", result: "fail" as const, reason: "The photo is blurry and the ID number can’t be read." },
    { key: "business", label: "Business details", result: "pass" as const },
    { key: "address", label: "Registered address", result: "pass" as const },
    { key: "owners", label: "Owners", result: "pass" as const },
    { key: "coi", label: "Certificate of incorporation", result: "pass" as const },
  ],
};
const noop = () => {};

export const ChangesRequested: Story = {
  render: () => (
    <KybStatusPanel
      status="rejected"
      reviewerNotes="Please send a recent utility bill for the business address and a clearer photo of Brian’s ID."
      reviewFindings={findings}
      submittedAt="2026-12-12T09:00:00Z"
      reviewedAt="2026-12-16T09:00:00Z"
      onStart={noop}
      actionLabel="Fix and resubmit"
    />
  ),
};
export const ChangesRequestedNoFindings: Story = {
  render: () => <KybStatusPanel status="rejected" reviewerNotes="We couldn’t match the registration number." onStart={noop} />,
};
export const InReview: Story = { render: () => <KybStatusPanel status="submitted" submittedAt="2026-12-18T12:42:00Z" /> };
export const NotStarted: Story = { render: () => <KybStatusPanel status="pending" onStart={noop} actionLabel="Start verification" /> };
export const Verified: Story = { render: () => <KybStatusPanel status="approved" reviewedAt="2026-12-19T10:00:00Z" /> };
export const Loading: Story = { render: () => <KybStatusPanel status={undefined} loading /> };
export const Expired: Story = { render: () => <KybStatusPanel status="expired" onStart={noop} actionLabel="Start again" /> };

export const HomeBanners: Story = {
  render: () => (
    <div className="flex max-w-3xl flex-col gap-4">
      <KybHomeBanner status="pending" onStart={noop} actionLabel="Start verification" />
      <KybHomeBanner status="submitted" />
      <KybHomeBanner status="rejected" reviewFindings={findings} onSeeChanges={noop} />
      <KybHomeBanner status="expired" onStart={noop} />
    </div>
  ),
};

export const DarkChangesRequested: Story = {
  globals: { theme: "dark" },
  render: () => <KybStatusPanel status="rejected" reviewFindings={findings} reviewerNotes="Please send a recent bill." onStart={noop} />,
};
