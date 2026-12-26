import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { mobileNumberError } from "@/lib/services/phone";
import { Field } from "./Field";
import { PhoneInput } from "./PhoneInput";

function Demo({ dialCode, initial }: { dialCode: string; initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <Field
      label="Recipient mobile number"
      hint="Type the number without the country code — a leading 0 is dropped."
      error={mobileNumberError(value, dialCode) || undefined}
    >
      <PhoneInput dialCode={dialCode} value={value} onValueChange={setValue} placeholder="712345678" />
    </Field>
  );
}

const meta = {
  title: "UI/PhoneInput",
  component: Demo,
  args: { dialCode: "254", initial: "" },
  decorators: [(Story) => <div className="max-w-sm"><Story /></div>],
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Valid: Story = { args: { dialCode: "237", initial: "+237671234567" } };
export const TooShort: Story = { args: { dialCode: "237", initial: "+2376712" } };
