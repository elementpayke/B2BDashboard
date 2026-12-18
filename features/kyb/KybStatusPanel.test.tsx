// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import KybHomeBanner from "./KybHomeBanner";
import KybStatusPanel from "./KybStatusPanel";

afterEach(cleanup);

/** The shape compliance's webhook stores on the profile (review_findings). */
const findings = {
  summary: "Please send a recent bill and a clearer ID photo.",
  items: [
    { key: "proof_of_address", label: "Proof of business address", result: "fail", reason: "The bill is from June. We need one from the last 3 months." },
    { key: "identity", label: "Photo ID · Brian Kamau", result: "fail", reason: "The photo is blurry." },
    { key: "business_profile", label: "Business details", result: "pass" },
    { key: "bogus", result: "maybe" },
  ],
} as never;

describe("KybStatusPanel", () => {
  it("shows a skeleton while the status loads", () => {
    render(<KybStatusPanel status={undefined} loading />);
    expect(screen.getByRole("status").textContent).toMatch(/Loading/);
  });

  it("lists each failed check with its reason and hides passed ones in a disclosure", () => {
    const onStart = vi.fn();
    render(
      <KybStatusPanel
        status="rejected"
        reviewerNotes="Please send a recent bill and a clearer ID photo."
        reviewFindings={findings}
        submittedAt="2026-12-12T10:00:00Z"
        reviewedAt="2026-12-16T10:00:00Z"
        onStart={onStart}
        actionLabel="Fix and resubmit"
      />,
    );
    expect(screen.getByRole("heading", { name: "We need a few changes" })).toBeTruthy();
    const toFix = within(screen.getByRole("list", { name: "To fix" })).getAllByRole("listitem");
    expect(toFix).toHaveLength(2);
    expect(toFix[0].textContent).toContain("The bill is from June");
    expect(screen.getByText("1 check passed")).toBeTruthy();
    expect(screen.getByText("Note from compliance")).toBeTruthy();
    expect(screen.getByText("2 of 3 checks")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fix and resubmit" }));
    expect(onStart).toHaveBeenCalled();
  });

  it("still offers a way forward when compliance sent no structured findings", () => {
    render(<KybStatusPanel status="rejected" reviewerNotes="Call us." onStart={() => {}} />);
    expect(screen.queryByRole("list", { name: "To fix" })).toBeNull();
    expect(screen.getByText("Call us.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fix and resubmit" })).toBeTruthy();
  });

  it("tells a business in review that more may be asked", () => {
    render(<KybStatusPanel status="submitted" submittedAt="2026-12-18T12:00:00Z" />);
    expect(screen.getByRole("heading", { name: "Submitted for review" })).toBeTruthy();
    expect(screen.getByText("We may ask for more.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("starts verification from the not-started state", () => {
    const onStart = vi.fn();
    render(<KybStatusPanel status="pending" onStart={onStart} actionLabel="Start verification" />);
    fireEvent.click(screen.getByRole("button", { name: "Start verification" }));
    expect(onStart).toHaveBeenCalled();
  });

  it("confirms an approved business", () => {
    render(<KybStatusPanel status="approved" />);
    expect(screen.getByRole("heading", { name: "Your business is verified" })).toBeTruthy();
  });
});

describe("KybHomeBanner", () => {
  it("renders nothing while unknown or once approved", () => {
    const { container, rerender } = render(<KybHomeBanner status={undefined} />);
    expect(container.textContent).toBe("");
    rerender(<KybHomeBanner status="approved" />);
    expect(container.textContent).toBe("");
  });

  it("counts requested changes and links to the fix list", () => {
    const onSeeChanges = vi.fn();
    const onStart = vi.fn();
    render(<KybHomeBanner status="rejected" reviewFindings={findings} onSeeChanges={onSeeChanges} onStart={onStart} />);
    expect(screen.getByText(/needs 2 things/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "See what to fix" }));
    expect(onSeeChanges).toHaveBeenCalled();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("has no action while in review", () => {
    render(<KybHomeBanner status="submitted" onStart={() => {}} />);
    expect(screen.getByText("Verification in review")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("starts verification when not yet submitted", () => {
    const onStart = vi.fn();
    render(<KybHomeBanner status="pending" onStart={onStart} actionLabel="Continue verification" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue verification" }));
    expect(onStart).toHaveBeenCalled();
  });
});
