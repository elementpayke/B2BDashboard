import * as React from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QK } from "@/lib/api/queryKeys";
import type { SendOptions } from "@/lib/services/unifiedSends";
import InteracSend from "./InteracSend";

const LIVE: SendOptions = {
  methods: [{ key: "interac", label: "Interac e-Transfer", status: "live" }],
  destinations: [
    {
      id: "dst_ca_interac_email",
      method: "interac",
      country: "CA",
      currency: "CAD",
      name: "Interac e-Transfer",
      account_field: { type: "email", label: "Recipient's email" },
      limits: { currency: "CAD", max: "25000.00" },
      status: "live",
      source_account_ids: ["acc_cad"],
    },
  ],
  sources: [{ account_id: "acc_cad", label: "CAD account", currency: "CAD", available: "12480.55" }],
};

const NO_CAD: SendOptions = {
  methods: [{ key: "interac", label: "Interac e-Transfer", status: "unavailable" }],
  destinations: [],
  sources: [],
};

/** Seeds `/v1/sends/options` in a private cache; `null` leaves it loading. */
function WithOptions({ options, children }: { options: SendOptions | null; children: React.ReactNode }) {
  const [client] = React.useState(() => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    if (options) qc.setQueryData([QK.sendOptions], options);
    else qc.setQueryDefaults([QK.sendOptions], { queryFn: () => new Promise<SendOptions>(() => {}) });
    return qc;
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const meta = {
  title: "Features/Send flow/Interac",
  component: InteracSend,
  args: { onBack: () => {}, onClose: () => {}, onViewTransactions: () => {} },
  render: (args, { parameters }) => (
    <WithOptions options={(parameters.options as SendOptions | null | undefined) ?? null}>
      <div className="mx-auto max-w-130 p-6">
        <InteracSend {...args} />
      </div>
    </WithOptions>
  ),
} satisfies Meta<typeof InteracSend>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Recipient form: name, email, security question and answer, address. */
export const Form: Story = { parameters: { options: LIVE } };

/** The business has no CAD account yet. */
export const NoCadAccount: Story = { parameters: { options: NO_CAD } };

/** Waiting for `/v1/sends/options`. */
export const Loading: Story = { parameters: { options: null } };
