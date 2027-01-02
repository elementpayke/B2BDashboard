// @vitest-environment jsdom

import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PhoneInput } from "./PhoneInput";

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <PhoneInput aria-label="Phone" dialCode="237" value={value} onValueChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("PhoneInput", () => {
  it("shows the corridor code and stores E.164", () => {
    render(<Harness />);
    expect(screen.getByText("+237")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "671234567" } });
    expect(screen.getByTestId("value").textContent).toBe("+237671234567");
  });

  it("drops a trunk 0 and folds a pasted full number into the prefix", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Phone") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "0671234567" } });
    expect(screen.getByTestId("value").textContent).toBe("+237671234567");
    fireEvent.change(input, { target: { value: "+237 6 71 23 45 67" } });
    expect(screen.getByTestId("value").textContent).toBe("+237671234567");
    expect(input.value).toBe("671234567");
  });

  it("reads a full number typed without the plus as the same number", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Phone") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "237671234567" } });
    expect(screen.getByTestId("value").textContent).toBe("+237671234567");
    expect(input.value).toBe("671234567");
    // Still typing: nothing is cut until the number is complete.
    fireEvent.change(input, { target: { value: "23767123" } });
    expect(screen.getByTestId("value").textContent).toBe("+23723767123");
  });

  it("clears to empty", () => {
    render(<Harness initial="+237671234567" />);
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "" } });
    expect(screen.getByTestId("value").textContent).toBe("");
  });
});
