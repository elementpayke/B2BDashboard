// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BankDetailsOffer from "./BankDetailsOffer";

describe("BankDetailsOffer", () => {
  it("says what the account can do now and shows its Mboka number", () => {
    render(<BankDetailsOffer currency="usd" mbokaNumber="8800112233" onGenerate={vi.fn()} onCheck={vi.fn()} />);

    expect(screen.getByRole("region", { name: "Get USD bank details" })).toBeInTheDocument();
    const now = screen.getByRole("list", { name: "Available now" });
    expect(now.textContent).toContain("Move between your accounts");
    expect(now.textContent).toContain("Fund cards");
    expect(screen.getByText("8800112233")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy Mboka number" })).toBeInTheDocument();
  });

  it("leaves the number out when the account has none, and cards out for other currencies", () => {
    render(<BankDetailsOffer currency="KES" onGenerate={vi.fn()} onCheck={vi.fn()} />);
    expect(screen.queryByText("Mboka number")).not.toBeInTheDocument();
    expect(screen.queryByText("Fund cards")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Get KES bank details" })).toBeInTheDocument();
  });

  it("does nothing until the user asks, then generates once", async () => {
    const onGenerate = vi.fn().mockResolvedValue(true);
    render(<BankDetailsOffer currency="USD" mbokaNumber="8800112233" onGenerate={onGenerate} onCheck={vi.fn()} />);
    expect(onGenerate).not.toHaveBeenCalled();

    const button = screen.getByRole("button", { name: "Generate bank details" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(onGenerate).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("tells the user when the request went through but the details aren't ready", async () => {
    const onGenerate = vi.fn().mockResolvedValue(false);
    const onCheck = vi.fn().mockResolvedValue(false);
    render(
      <BankDetailsOffer
        currency="USD"
        mbokaNumber="8800112233"
        onGenerate={onGenerate}
        onCheck={onCheck}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Generate bank details" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^Requested\./));

    // Looking again must not ask the provider to generate (and charge) again.
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() => expect(onCheck).toHaveBeenCalledTimes(1));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("shows the backend's message when the request fails and lets the user retry", async () => {
    const onGenerate = vi
      .fn()
      .mockRejectedValueOnce(new Error("Bank details were requested a moment ago. Try again shortly."))
      .mockResolvedValueOnce(false);
    render(<BankDetailsOffer currency="USD" mbokaNumber="8800112233" onGenerate={onGenerate} onCheck={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Generate bank details" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("requested a moment ago"),
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Generate bank details" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(onGenerate).toHaveBeenCalledTimes(2);
  });
});
