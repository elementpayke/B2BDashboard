import * as React from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Flag } from "@/components/patterns/flow";
import { flagUrl } from "@/lib/services/recipients";
import { Combobox, type ComboboxOption } from "./Combobox";
import { Field } from "./Field";

const meta = { title: "UI/Combobox" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const COUNTRIES: [string, string, string][] = [
  ["AR", "Argentina", "ARS"],
  ["BW", "Botswana", "BWP"],
  ["CA", "Canada", "CAD"],
  ["CO", "Colombia", "COP"],
  ["KE", "Kenya", "KES"],
  ["NG", "Nigeria", "NGN"],
  ["ZA", "South Africa", "ZAR"],
  ["TZ", "Tanzania", "TZS"],
  ["US", "United States", "USD"],
];

const OPTIONS: ComboboxOption[] = [
  ...COUNTRIES.map(([code, label, currency]) => ({
    value: code,
    label,
    trailing: currency,
    leading: <Flag url={flagUrl(code)} className="size-6" />,
  })),
  ...["AED", "CAD", "EUR", "USD"].map((c) => ({ value: `INT_${c}`, label: `International · ${c}`, trailing: c })),
];

function Demo({ options, initial = "" }: { options: ComboboxOption[]; initial?: string }) {
  const [value, setValue] = React.useState(initial);
  return (
    <div className="max-w-md p-6">
      <Field label="Country of the bank account">
        <Combobox value={value} onChange={setValue} options={options} placeholder="Choose a country" searchPlaceholder="Search countries or currencies" />
      </Field>
    </div>
  );
}

/** Long list: a search box filters by name or currency code. */
export const Countries: Story = { render: () => <Demo options={OPTIONS} /> };

export const Selected: Story = { render: () => <Demo options={OPTIONS} initial="KE" /> };

/** 8 options or fewer: no search box. */
export const ShortList: Story = { render: () => <Demo options={OPTIONS.slice(0, 4)} /> };
