import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { CodeInput } from "@/components/ui/CodeInput";
import { VerifyEmailScreen } from "./VerifyEmailScreen";

const meta = {
  title: "Features/Verify email",
  component: VerifyEmailScreen,
  parameters: { layout: "fullscreen" },
  args: {
    initialEmail: "ops@amani.co.ke",
    verify: async () => {},
    resend: async () => {},
  },
} satisfies Meta<typeof VerifyEmailScreen>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Arrived from signup: the email is known, only the code is asked for. */
export const FromSignup: Story = {};

/** Opened directly or after a reload with no handoff: asks for the email too. */
export const NoEmail: Story = { args: { initialEmail: "" } };

export const WrongCode: Story = {
  args: {
    verify: async () => {
      throw new Error("That code is incorrect or has expired.");
    },
  },
};

/** The bare primitive, numeric (TOTP) and alphanumeric (email codes). */
export const CodeInputPrimitive: Story = {
  render: () => {
    function Demo() {
      const [numeric, setNumeric] = useState("");
      const [alpha, setAlpha] = useState("A3B");
      return (
        <div data-slot="story" className="flex max-w-md flex-col gap-6 p-8">
          <CodeInput label="Authenticator code" value={numeric} onChange={setNumeric} />
          <CodeInput label="Email code" charset="alphanumeric" value={alpha} onChange={setAlpha} />
        </div>
      );
    }
    return <Demo />;
  },
};
