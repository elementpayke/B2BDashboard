import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import KybFlow from "./KybFlow";
import { docRows, fakeWizard, filledDraft, useFakeWizard } from "./KybFlow.fixtures";
import type { KybFlowProps, KybWizardView } from "./types";

const meta = {
  title: "Features/Business verification (KYB)",
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every story is clickable: Back, Continue, uploads and Edit all work against an in-memory wizard. */
function Live({
  screen,
  ...initial
}: Partial<KybWizardView> & { screen?: KybFlowProps["initialScreen"]; keepLoading?: boolean }) {
  const wizard = useFakeWizard(initial);
  return <KybFlow wizard={wizard} onClose={() => {}} initialScreen={screen} />;
}

/** Click through every step; edits stick. */
export const Interactive: Story = { render: () => <Live /> };

export const BusinessFilled: Story = { render: () => <Live draft={filledDraft()} /> };

export const Owners: Story = { render: () => <Live step={2} screen="owners" draft={filledDraft()} /> };

export const DocumentsFailed: Story = {
  render: () => <Live step={3} draft={filledDraft()} error="Document checklist is unavailable right now." />,
};

/** Stays on the loading state; Back still works. */
export const DocumentsLoading: Story = { render: () => <Live step={3} draft={filledDraft()} keepLoading /> };

/** One upload in flight (finishes in a second), one failed — pick a file or Try again. */
export const DocumentsInProgress: Story = {
  render: () => <Live step={3} draft={filledDraft()} docRows={docRows("partial")} />,
};

export const Review: Story = {
  render: () => <Live step={4} draft={filledDraft()} docRows={docRows("done")} />,
};

/** Continue clears the error and moves on. */
export const ServerError: Story = {
  render: () => <Live step={2} draft={filledDraft()} error="We couldn’t save your details. Try again." />,
};

export const Submitted: Story = {
  render: () => <KybFlow wizard={fakeWizard({ submitted: true, submitOutcome: "submitted" })} onClose={() => {}} />,
};

export const Dark: Story = {
  globals: { theme: "dark" },
  render: () => <Live draft={filledDraft()} />,
};
