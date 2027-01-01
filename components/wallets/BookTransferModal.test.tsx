// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ preview: vi.fn(), confirm: vi.fn() }));
vi.mock("@/lib/services/bookTransfers", async () => {
  const actual = await vi.importActual<typeof import("@/lib/services/bookTransfers")>(
    "@/lib/services/bookTransfers",
  );
  return { ...actual, bookTransfersApi: api };
});

import BookTransferModal from "./BookTransferModal";

const source = { id: "acc_eur_1", currency: "EUR", assetType: "fiat" } as never;
const candidates = [
  { id: "acc_eur_1", currency: "EUR", assetType: "fiat" },
  { id: "acc_eur_2", currency: "EUR", assetType: "fiat" },
] as never[];

function open() {
  render(
    <BookTransferModal
      entityId="ent_1"
      source={source}
      candidates={candidates}
      onDone={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByDisplayValue(""), { target: { value: "500" } });
  fireEvent.click(screen.getByRole("button", { name: "Review move" }));
}

describe("BookTransferModal", () => {
  beforeEach(() => {
    api.preview.mockReset();
    api.confirm.mockReset().mockResolvedValue({ id: "bt_1", status: "completed" });
  });

  it("never confirms straight off the first click", async () => {
    api.preview.mockResolvedValue({
      preview_token: "tok_1",
      amount: "500.00",
      currency: "EUR",
      fee: "0.00",
    });
    open();

    expect(await screen.findByText("Step 2 · Review & confirm")).toBeInTheDocument();
    expect(api.preview).toHaveBeenCalledTimes(1);
    expect(api.confirm).not.toHaveBeenCalled();
  });

  it("shows amount, an explicit No fee, and the total before the user commits", async () => {
    api.preview.mockResolvedValue({
      preview_token: "tok_1",
      amount: "500.00",
      currency: "EUR",
      fee: "0.00",
    });
    open();

    await screen.findByText("Step 2 · Review & confirm");
    expect(screen.getByText("Amount")).toBeInTheDocument();
    expect(screen.getByText("No fee")).toBeInTheDocument();
    // Fee is an explicit zero, so the total is the amount — an identity, not
    // a client-side sum. Both rows carry it.
    expect(screen.getByText("Total deducted")).toBeInTheDocument();
    expect(screen.getAllByText("500.00 EUR")).toHaveLength(2);
  });

  it("shows a real fee and the aggregator's own total", async () => {
    api.preview.mockResolvedValue({
      preview_token: "tok_1",
      amount: "500.00",
      currency: "EUR",
      fee: "1.25",
      total_debit: "501.25",
    });
    open();

    await screen.findByText("Step 2 · Review & confirm");
    expect(screen.getByText("1.25 EUR")).toBeInTheDocument();
    expect(screen.getByText("501.25 EUR")).toBeInTheDocument();
  });

  it("says when an unpriced fee lands rather than implying the move is free", async () => {
    api.preview.mockResolvedValue({
      preview_token: "tok_1",
      amount: "500.00",
      currency: "EUR",
    });
    open();

    await screen.findByText("Step 2 · Review & confirm");
    expect(screen.queryByText("No fee")).toBeNull();
    expect(screen.getAllByText("Shown on your statement once settled")).toHaveLength(2);
  });

  it("confirms with the preview token only after the review step", async () => {
    api.preview.mockResolvedValue({
      preview_token: "tok_1",
      amount: "500.00",
      currency: "EUR",
      fee: "0.00",
    });
    open();

    await screen.findByText("Step 2 · Review & confirm");
    fireEvent.click(screen.getByRole("button", { name: "Confirm move" }));
    await waitFor(() => expect(api.confirm).toHaveBeenCalledTimes(1));
    expect(api.confirm.mock.calls[0][2]).toMatchObject({ preview_token: "tok_1" });
  });

  it("goes back to the form without sending anything", async () => {
    api.preview.mockResolvedValue({
      preview_token: "tok_1",
      amount: "500.00",
      currency: "EUR",
      fee: "0.00",
    });
    open();

    await screen.findByText("Step 2 · Review & confirm");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("button", { name: "Review move" })).toBeInTheDocument();
    expect(api.confirm).not.toHaveBeenCalled();
  });
});

const lookup = vi.hoisted(() => ({ findRecipient: vi.fn() }));
vi.mock("@/lib/services/depositAccounts", async () => {
  const actual = await vi.importActual<typeof import("@/lib/services/depositAccounts")>(
    "@/lib/services/depositAccounts",
  );
  return { ...actual, depositAccountsApi: { ...actual.depositAccountsApi, ...lookup } };
});

describe("BookTransferModal — send to another Mboka account", () => {
  const usd = { id: "58", currency: "USD", assetType: "fiat", displayName: "Main" } as never;

  function openTo(recipient: unknown) {
    lookup.findRecipient.mockReset();
    if (recipient instanceof Error) lookup.findRecipient.mockRejectedValue(recipient);
    else lookup.findRecipient.mockResolvedValue(recipient);
    api.preview.mockReset().mockResolvedValue({ preview_token: "tok_1", amount: "25.00", fee: "0" });
    api.confirm.mockReset().mockResolvedValue({ id: "bt_1", status: "completed" });
    render(
      <BookTransferModal entityId="ent_1" source={usd} candidates={[usd]} onDone={vi.fn()} onCancel={vi.fn()} />,
    );
  }

  it("starts on the Mboka number when there is no other account of mine", () => {
    openTo({});
    expect((screen.getByLabelText("Send to") as HTMLSelectElement).value).toBe("mboka");
    expect(screen.getByLabelText("Mboka number")).toBeInTheDocument();
    // Nothing to review until a recipient is found.
    expect(screen.getByRole("button", { name: "Review transfer" })).toBeDisabled();
  });

  it("finds the recipient, names them, and sends to their account", async () => {
    openTo({ account_id: "91", currency: "USD", holder_name: "Acme Trading Ltd", is_own: false });

    fireEvent.change(screen.getByLabelText("Mboka number"), { target: { value: " 8800 112233 " } });
    fireEvent.click(screen.getByRole("button", { name: "Find account" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Acme Trading Ltd"));
    expect(lookup.findRecipient).toHaveBeenCalledWith("8800112233", "USD");

    fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Review transfer" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    expect(api.preview.mock.calls[0][2]).toMatchObject({ destination_account_id: "91", amount: "25" });

    const summary = await screen.findByRole("group", { name: "Move summary" });
    expect(summary.textContent).toContain("Acme Trading Ltd · 8800112233");
    expect(screen.getByRole("note").textContent).toMatch(/can't be undone/);

    fireEvent.click(screen.getByRole("button", { name: "Confirm and send" }));
    await waitFor(() => expect(api.confirm).toHaveBeenCalled());
    expect(api.confirm.mock.calls[0][2]).toMatchObject({ destination_account_id: "91" });
  });

  it("forgets the recipient when the number is edited", async () => {
    openTo({ account_id: "91", currency: "USD", holder_name: "Acme Trading Ltd", is_own: false });
    fireEvent.change(screen.getByLabelText("Mboka number"), { target: { value: "8800112233" } });
    fireEvent.click(screen.getByRole("button", { name: "Find account" }));
    await screen.findByRole("status");

    fireEvent.change(screen.getByLabelText("Mboka number"), { target: { value: "8800112234" } });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review transfer" })).toBeDisabled();
  });

  it("shows the backend's message when no account has that number", async () => {
    const { ApiRequestError } = await import("@/lib/apiClient");
    const notFound = Object.assign(Object.create(ApiRequestError.prototype), {
      message: "We couldn't find a Mboka account with that number. Check it and try again.",
    });
    openTo(notFound);
    fireEvent.change(screen.getByLabelText("Mboka number"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Find account" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("couldn't find a Mboka account"),
    );
    expect(api.preview).not.toHaveBeenCalled();
  });

  it("refuses this account's own number", async () => {
    openTo({ account_id: "58", currency: "USD", holder_name: "Me", is_own: true });
    fireEvent.change(screen.getByLabelText("Mboka number"), { target: { value: "8800112233" } });
    fireEvent.click(screen.getByRole("button", { name: "Find account" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("own Mboka number"));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
