// @vitest-environment jsdom

import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CodeInput, type CodeCharset } from "./CodeInput";

function Harness({ charset, onComplete }: { charset: CodeCharset; onComplete?: (c: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <>
      <CodeInput label="Code" charset={charset} value={value} onChange={setValue} onComplete={onComplete} />
      <output data-testid="value">{value}</output>
    </>
  );
}

const boxes = () => screen.getAllByRole("textbox");
const value = () => screen.getByTestId("value").textContent;

describe("CodeInput", () => {
  it("is one labelled group of boxes", () => {
    render(<Harness charset="numeric" />);
    expect(screen.getByRole("group", { name: "Code" })).toBeInTheDocument();
    expect(boxes()).toHaveLength(6);
    expect(boxes()[0]).toHaveAttribute("autocomplete", "one-time-code");
    expect(boxes()[1]).toHaveAttribute("autocomplete", "off");
  });

  it("upper-cases letters for alphanumeric codes", () => {
    render(<Harness charset="alphanumeric" />);
    fireEvent.change(boxes()[0], { target: { value: "a" } });
    expect(value()).toBe("A");
  });

  it("drops letters for numeric codes", () => {
    render(<Harness charset="numeric" />);
    fireEvent.change(boxes()[0], { target: { value: "a" } });
    expect(value()).toBe("");
  });

  it("fills every box from a formatted paste and reports completion", () => {
    const onComplete = vi.fn();
    render(<Harness charset="alphanumeric" onComplete={onComplete} />);
    fireEvent.paste(boxes()[0], { clipboardData: { getData: () => " a3b-7k9 " } });
    expect(value()).toBe("A3B7K9");
    expect(onComplete).toHaveBeenCalledWith("A3B7K9");
  });

  it("steps back and clears on Backspace in an empty box", () => {
    render(<Harness charset="numeric" />);
    fireEvent.change(boxes()[0], { target: { value: "1" } });
    fireEvent.change(boxes()[1], { target: { value: "2" } });
    fireEvent.keyDown(boxes()[2], { key: "Backspace" });
    expect(value()).toBe("1");
  });
});
