/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { Field } from "./Field";
import { Input, Select, Textarea } from "./Input";
import { Menu, MenuItem } from "./Menu";
import { Amount, formatAmount } from "./Amount";
import { Badge } from "./Badge";
import { Dialog, DialogContent } from "./Dialog";
import { EmptyState } from "./EmptyState";
import { cn } from "@/lib/utils";

afterEach(cleanup);

describe("cn", () => {
  it("keeps a custom font size and a colour together (custom scale registered)", () => {
    expect(cn("text-sm text-primary")).toBe("text-sm text-primary");
  });
  it("lets later classes override earlier ones", () => {
    expect(cn("h-11 px-4", "px-6")).toBe("h-11 px-6");
  });
});

describe("Button", () => {
  it("defaults to type=button so it never submits a form by accident", () => {
    render(<Button>Send</Button>);
    expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("type", "button");
  });

  it("blocks clicks and announces busy while loading", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Confirm
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Confirm" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("renders the child element with asChild", () => {
    render(
      <Button asChild variant="link">
        <a href="https://mboka.finance/help">Help centre</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Help centre" });
    expect(link).toHaveAttribute("href", "https://mboka.finance/help");
    expect(link).not.toHaveAttribute("type");
  });
});

describe("Field", () => {
  it("links label, hint and control", () => {
    render(
      <Field label="Account name" hint="As shown on the bank statement">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Account name");
    expect(input).toHaveAccessibleDescription("As shown on the bank statement");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("marks the control invalid and announces the error instead of the hint", () => {
    render(
      <Field label="Amount" hint="Min 1.00" error="Enter at least 1.00">
        <Input mono />
      </Field>,
    );
    const input = screen.getByLabelText("Amount");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter at least 1.00");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter at least 1.00");
    expect(screen.queryByText("Min 1.00")).toBeNull();
  });

  it("supports a render function for custom controls", () => {
    render(<Field label="Note">{(p) => <textarea {...p} />}</Field>);
    expect(screen.getByLabelText("Note").tagName).toBe("TEXTAREA");
  });
});

describe("Amount", () => {
  it("formats with grouping and two decimals, keeping string precision", () => {
    expect(formatAmount("2481300")).toBe("2,481,300.00");
    expect(formatAmount(-12.5)).toBe("12.50");
    expect(formatAmount("not-a-number")).toBeNull();
  });

  it("signs inbound and outbound amounts", () => {
    const { container, rerender } = render(<Amount value="150" currency="USDC" direction="in" />);
    expect(container.textContent).toBe("+150.00USDC");
    rerender(<Amount value="150" currency="KES" direction="out" />);
    expect(container.textContent).toBe("−150.00KES");
  });

  it("renders a dash, not 0.00, when the value is missing", () => {
    render(<Amount value={null} currency="USD" />);
    expect(screen.getByLabelText("Amount unavailable")).toHaveTextContent("—");
  });
});

describe("Badge", () => {
  it("shows a dot so status is not colour-only", () => {
    const { container } = render(<Badge tone="success">Settled</Badge>);
    expect(container.querySelector("[aria-hidden]")).not.toBeNull();
    expect(screen.getByText("Settled")).toBeInTheDocument();
  });
});

describe("Dialog", () => {
  it("renders an accessible, titled dialog that closes on Escape", () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent title="Close account" description="This cannot be undone.">
          body
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Close account" });
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("stacks above a full-screen flow when opened from one", () => {
    render(
      <Dialog open>
        <DialogContent title="Convert from" layer="flow">
          body
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Convert from" });
    expect(dialog).toHaveClass("z-110");
    expect(dialog).not.toHaveClass("z-50");
  });
});

describe("Dialog — side placement", () => {
  it("renders as a drawer from the desktop breakpoint", () => {
    render(
      <Dialog open>
        <DialogContent title="Jane Wanjiku" placement="side">
          body
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Jane Wanjiku" });
    expect(dialog).toHaveAttribute("data-placement", "side");
    expect(dialog).toHaveClass("desktop:right-0");
    expect(dialog).not.toHaveClass("desktop:left-1/2");
  });
});

describe("Textarea", () => {
  it("is labelled through Field like an input", () => {
    render(
      <Field label="Note" hint="Only your team sees it">
        <Textarea />
      </Field>,
    );
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveAccessibleDescription("Only your team sees it");
  });
});

describe("Select", () => {
  it("is a labelled native select", () => {
    render(
      <Field label="Reason">
        <Select defaultValue="b">
          <option value="a">Suspected fraud</option>
          <option value="b">Other</option>
        </Select>
      </Field>,
    );
    expect(screen.getByRole("combobox", { name: "Reason" })).toHaveValue("b");
  });
});

describe("Menu", () => {
  it("opens from a labelled trigger and runs the chosen item", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <Menu label="More for Jane">
        <MenuItem onSelect={onEdit}>Edit details</MenuItem>
        <MenuItem tone="destructive" onSelect={onDelete}>
          Delete
        </MenuItem>
      </Menu>,
    );
    await user.click(screen.getByRole("button", { name: "More for Jane" }));
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveClass("text-destructive-text");
    await user.click(screen.getByRole("menuitem", { name: "Edit details" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("EmptyState", () => {
  it("announces error states", () => {
    render(<EmptyState tone="error" title="Couldn't load transactions" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load transactions");
  });
});
