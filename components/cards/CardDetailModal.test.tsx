// @vitest-environment jsdom

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CardDetailModal, { billingAddressFromKyb } from "./CardDetailModal";
import type { IssuedCard } from "@/lib/services/cards";

describe("billingAddressFromKyb", () => {
  it("returns null without street/city", () => {
    expect(billingAddressFromKyb(null)).toBeNull();
    expect(
      billingAddressFromKyb({
        street: "",
        city: "Miami",
        post_code: "33179",
        country: "US",
      }),
    ).toBeNull();
  });

  it("formats registered address for display and copy", () => {
    expect(
      billingAddressFromKyb({
        street: "390 NE 191ST ST",
        street2: "STE 8972",
        city: "MIAMI",
        state: "FL",
        post_code: "33179",
        country: "US",
      }),
    ).toEqual({
      line1: "390 NE 191ST ST, STE 8972",
      line2: "MIAMI, FL, 33179 · US",
      copyText: "390 NE 191ST ST\nSTE 8972\nMIAMI, FL, 33179\nUS",
    });
  });
});

const baseCard: IssuedCard = {
  id: "4",
  account_id: "acct_1",
  entity_id: "pcus_1",
  type: "virtual",
  status: "frozen",
  currency: "USD",
  card_name: "Ops",
  last_four: "4242",
};

const baseProps = {
  cardholderName: "Element Pay",
  accountLabel: "Ops",
  balance: "$1,240.00",
  billing: null as null,
  secrets: null as null,
  secretsBusy: false,
  secretsError: "",
  freezeBusy: false,
  freezeError: "",
  copiedField: "",
  onCopy: () => () => {},
  onToggleReveal: vi.fn(),
  onToggleFreeze: vi.fn(),
  onDelete: vi.fn(async () => {}),
  deleteBusy: false,
  deleteError: "",
};

describe("CardDetailModal freeze UX", () => {
  it("shows Frozen on the face and offers Unfreeze", () => {
    render(
      <CardDetailModal
        {...baseProps}
        card={baseCard}
        onToggleReveal={vi.fn()}
        onToggleFreeze={vi.fn()}
      />,
    );
    expect(screen.getAllByText("Frozen").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Unfreeze" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("surfaces freeze errors", () => {
    render(
      <CardDetailModal
        {...baseProps}
        card={{ ...baseCard, status: "active" }}
        freezeError="Partner rejected freeze"
        onToggleReveal={vi.fn()}
        onToggleFreeze={vi.fn()}
      />,
    );
    expect(screen.getByText("Partner rejected freeze")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Freeze" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("flips on click and requests reveal", () => {
    const onToggleReveal = vi.fn();
    render(
      <CardDetailModal
        {...baseProps}
        card={{ ...baseCard, status: "active" }}
        onToggleReveal={onToggleReveal}
        onToggleFreeze={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    expect(onToggleReveal).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Hide details" })).toHaveAttribute("aria-pressed", "true");
  });

  it("has a single close control — the modal header owns it", () => {
    render(<CardDetailModal {...baseProps} card={{ ...baseCard, status: "active" }} />);
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });

  it("names every action and has no recent-activity panel", () => {
    render(<CardDetailModal {...baseProps} card={{ ...baseCard, status: "active" }} />);
    const actions = within(screen.getByRole("group", { name: "Card actions" }));
    expect(actions.getByRole("button", { name: "Show details" })).toBeInTheDocument();
    expect(actions.getByRole("button", { name: "Freeze" })).toBeInTheDocument();
    expect(actions.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(screen.queryByText("Recent activity")).not.toBeInTheDocument();
  });
});

describe("CardDetailModal delete", () => {
  it("asks for confirmation before deleting", async () => {
    const onDelete = vi.fn(async () => {});
    render(<CardDetailModal {...baseProps} card={{ ...baseCard, status: "active" }} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this card?" });
    expect(dialog).toHaveTextContent("Ops ···· 4242 stops working right away");
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Keep card" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Delete this card?" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const again = await screen.findByRole("dialog", { name: "Delete this card?" });
    await act(async () => {
      fireEvent.click(within(again).getByRole("button", { name: "Delete card" }));
    });
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("keeps the dialog open and shows the error when delete fails", async () => {
    const onDelete = vi.fn(async () => {
      throw new Error("Card delete failed");
    });
    const { rerender } = render(
      <CardDetailModal {...baseProps} card={{ ...baseCard, status: "active" }} onDelete={onDelete} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this card?" });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete card" }));
    });
    rerender(
      <CardDetailModal
        {...baseProps}
        card={{ ...baseCard, status: "active" }}
        onDelete={onDelete}
        deleteError="Card delete failed"
      />,
    );
    expect(screen.getByRole("dialog", { name: "Delete this card?" })).toHaveTextContent("Card delete failed");
  });
});

describe("CardDetailModal freeze label", () => {
  it("says Freezing… while freezing even if the card already shows frozen", () => {
    const onToggleFreeze = vi.fn();
    const { rerender } = render(
      <CardDetailModal {...baseProps} card={{ ...baseCard, status: "active" }} onToggleFreeze={onToggleFreeze} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Freeze" }));
    expect(onToggleFreeze).toHaveBeenCalledTimes(1);
    // Mid-request the card flips to frozen while the request is still busy.
    rerender(
      <CardDetailModal {...baseProps} card={{ ...baseCard, status: "blocked" }} freezeBusy onToggleFreeze={onToggleFreeze} />,
    );
    expect(screen.getByRole("button", { name: "Freezing…" })).toBeDisabled();
    rerender(<CardDetailModal {...baseProps} card={{ ...baseCard, status: "blocked" }} onToggleFreeze={onToggleFreeze} />);
    expect(screen.getByRole("button", { name: "Unfreeze" })).toHaveAttribute("aria-pressed", "true");
  });
});
