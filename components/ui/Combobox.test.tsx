/** @vitest-environment jsdom */

import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Combobox, type ComboboxOption } from "./Combobox";
import { Dialog, DialogContent } from "./Dialog";
import { Field } from "./Field";

const COUNTRIES: ComboboxOption[] = [
  { value: "AR", label: "Argentina", trailing: "ARS" },
  { value: "BW", label: "Botswana", trailing: "BWP" },
  { value: "CA", label: "Canada", trailing: "CAD" },
  { value: "CO", label: "Colombia", trailing: "COP" },
  { value: "KE", label: "Kenya", trailing: "KES" },
  { value: "NG", label: "Nigeria", trailing: "NGN" },
  { value: "ZA", label: "South Africa", trailing: "ZAR" },
  { value: "TZ", label: "Tanzania", trailing: "TZS" },
  { value: "US", label: "United States", trailing: "USD" },
  { value: "INT_EUR", label: "International · EUR", trailing: "EUR" },
];

function Harness({ onChange = () => {}, initial = "", options = COUNTRIES, inDialog = false }: {
  onChange?: (v: string) => void;
  initial?: string;
  options?: ComboboxOption[];
  inDialog?: boolean;
}) {
  const [value, setValue] = React.useState(initial);
  const field = (
    <Field label="Country of the bank account" error={value === "NG" ? "Not live yet." : undefined}>
      <Combobox
        value={value}
        options={options}
        placeholder="Choose a country"
        onChange={(v) => {
          setValue(v);
          onChange(v);
        }}
      />
    </Field>
  );
  return inDialog ? (
    <Dialog open>
      <DialogContent title="How do you pay Joe?">{field}</DialogContent>
    </Dialog>
  ) : (
    field
  );
}

describe("Combobox", () => {
  it("is labelled by its Field and shows the placeholder until a choice is made", () => {
    render(<Harness />);
    const trigger = screen.getByRole("combobox", { name: "Country of the bank account" });
    expect(trigger).toHaveTextContent("Choose a country");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("picks an option by click and shows it with its currency", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const trigger = screen.getByRole("combobox", { name: "Country of the bank account" });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("option")).toHaveLength(COUNTRIES.length);
    fireEvent.click(screen.getByRole("option", { name: /Kenya/ }));
    expect(onChange).toHaveBeenCalledWith("KE");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger).toHaveTextContent(/Kenya\s*KES/);
  });

  it("marks the current value selected when reopened", () => {
    render(<Harness initial="CA" />);
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.getByRole("option", { name: /Canada/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: /Kenya/ })).toHaveAttribute("aria-selected", "false");
  });

  it("searches by name or currency code and picks with the keyboard", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole("combobox"));
    const search = screen.getByRole("searchbox", { name: "Search" });
    fireEvent.change(search, { target: { value: "tz" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["TanzaniaTZS"]);
    fireEvent.change(search, { target: { value: "international" } });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("INT_EUR");
  });

  it("moves the highlight with the arrow keys", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole("combobox"));
    const search = screen.getByRole("searchbox");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(search).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: /Canada/ }).id);
    fireEvent.keyDown(search, { key: "End" });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("INT_EUR");
  });

  it("says when nothing matches", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });

  it("hides the search box for short lists", () => {
    render(<Harness options={COUNTRIES.slice(0, 3)} />);
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  it("wires the Field error to the trigger", () => {
    render(<Harness initial="NG" />);
    const trigger = screen.getByRole("combobox");
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAccessibleDescription("Not live yet.");
  });

  it("works inside a Dialog", () => {
    const onChange = vi.fn();
    render(<Harness inDialog onChange={onChange} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Country of the bank account" }));
    fireEvent.click(screen.getByRole("option", { name: /United States/ }));
    expect(onChange).toHaveBeenCalledWith("US");
    expect(screen.getByRole("dialog", { name: "How do you pay Joe?" })).toBeInTheDocument();
  });
});
