// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import KybFlow from "./KybFlow";
import { docRows, fakeWizard, filledDraft, useFakeWizard } from "./KybFlow.fixtures";
import type { KybWizardView } from "./types";

afterEach(cleanup);

function Live({ initial, onNext }: { initial?: Partial<KybWizardView>; onNext?: () => void }) {
  const w = useFakeWizard(initial);
  return (
    <KybFlow
      wizard={{
        ...w,
        nextStep: async () => {
          onNext?.();
          await w.nextStep();
        },
      }}
      onClose={() => {}}
    />
  );
}

const heading = () => screen.getByRole("heading", { level: 1 });
const continueBtn = () => screen.getByRole("button", { name: /^Continue to / });

describe("KybFlow", () => {
  it("opens as a labelled full-screen dialog on the first step", () => {
    render(<Live />);
    expect(screen.getByRole("dialog", { name: "Tell us about your business" })).toBeTruthy();
    expect(continueBtn().textContent).toBe("Continue to activity");
    expect(screen.getByRole("progressbar", { name: "Verification progress" }).getAttribute("aria-valuenow")).toBe("1");
  });

  it("shows each missing field's error under that field and doesn't advance", async () => {
    const onNext = vi.fn();
    render(<Live onNext={onNext} />);
    await act(async () => fireEvent.click(continueBtn()));
    const name = screen.getByRole("textbox", { name: "Legal business name" });
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Enter your business’s legal name.")).toBeTruthy();
    expect(screen.getByText("Choose a business type.")).toBeTruthy();
    expect(onNext).not.toHaveBeenCalled();
    expect(heading().textContent).toBe("Tell us about your business");
  });

  it("clears an error as soon as the field is fixed", async () => {
    render(<Live />);
    await act(async () => fireEvent.click(continueBtn()));
    fireEvent.change(screen.getByRole("textbox", { name: "Legal business name" }), { target: { value: "Acme Ltd" } });
    expect(screen.queryByText("Enter your business’s legal name.")).toBeNull();
  });

  it("asks for the business name first and picks business type from a dropdown", async () => {
    render(<Live />);
    const firstField = screen.getAllByRole("textbox")[0];
    expect(firstField).toBe(screen.getByRole("textbox", { name: "Legal business name" }));
    fireEvent.click(screen.getByRole("button", { name: /Business type/ }));
    fireEvent.click(await screen.findByRole("option", { name: "LLC" }));
    expect(screen.getByRole("button", { name: "Business type: LLC" })).toBeTruthy();
  });

  it("builds the date from day, month and year boxes", async () => {
    render(<Live initial={{ draft: { ...filledDraft(), incorporationDate: "" } }} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Day" }), { target: { value: "5" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Month" }), { target: { value: "3" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Year" }), { target: { value: "2020" } });
    await act(async () => fireEvent.click(continueBtn()));
    expect(heading().textContent).toBe("What does your business do?");
  });

  it("walks business → activity locally, then hands off to the wizard for address", async () => {
    const onNext = vi.fn();
    render(<Live initial={{ draft: filledDraft() }} onNext={onNext} />);
    await act(async () => fireEvent.click(continueBtn()));
    expect(heading().textContent).toBe("What does your business do?");
    expect(onNext).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(continueBtn()));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(heading().textContent).toBe("Where is your business registered?");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Back" })));
    expect(heading().textContent).toBe("What does your business do?");
  });

  it("copies the business address into an owner's home address", async () => {
    const draft = filledDraft();
    draft.associates[0] = { ...draft.associates[0], street: "", city: "" };
    render(<Live initial={{ step: 2, draft }} />);
    await act(async () => fireEvent.click(continueBtn())); // address → owners
    expect(heading().textContent).toBe("Who owns the business?");
    fireEvent.click(screen.getByRole("checkbox", { name: "Same as the business address" }));
    expect(screen.queryByRole("textbox", { name: "Street address" })).toBeNull();
  });

  it("asks who owns the rest when listed ownership is under 100%", async () => {
    const draft = filledDraft();
    draft.associates[0] = { ...draft.associates[0], ownershipPercentage: "60" };
    render(<Live initial={{ step: 2, draft }} />);
    await act(async () => fireEvent.click(continueBtn()));
    expect(screen.getByRole("textbox", { name: "Who owns the other 40%?" })).toBeTruthy();
    await act(async () => fireEvent.click(continueBtn()));
    expect(screen.getByText("Tell us who owns the rest.")).toBeTruthy();
  });

  it("prefills 100% ownership for a sole trader", async () => {
    const draft = filledDraft();
    draft.businessType = "SoleTrader";
    draft.associates[0] = { ...draft.associates[0], ownershipPercentage: "" };
    render(<Live initial={{ step: 2, draft }} />);
    await act(async () => fireEvent.click(continueBtn()));
    expect((screen.getByRole("textbox", { name: "Ownership" }) as HTMLInputElement).value).toBe("100");
    expect(screen.getByText("As a sole trader, add yourself as the owner with 100%.")).toBeTruthy();
  });

  it("asks how many owners and shows one card per owner", async () => {
    render(<Live initial={{ step: 2, draft: filledDraft() }} />);
    await act(async () => fireEvent.click(continueBtn()));
    const two = screen.getByRole("radio", { name: "2" }) as HTMLInputElement;
    expect((screen.getByRole("radio", { name: "1" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(two);
    expect(two.checked).toBe(true);
    expect(within(screen.getByRole("list", { name: "Owners" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Owner 2/, expanded: true })).toBeTruthy();
  });

  it("confirms before a lower count drops an owner who has details", async () => {
    const draft = filledDraft();
    draft.associates.push({ ...draft.associates[0], id: "owner-2", firstName: "Brian", lastName: "Kamau" });
    render(<Live initial={{ step: 2, draft }} />);
    await act(async () => fireEvent.click(continueBtn()));
    fireEvent.click(screen.getByRole("radio", { name: "1" }));
    expect(screen.getByRole("dialog", { name: "Remove Brian Kamau?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(within(screen.getByRole("list", { name: "Owners" })).getAllByRole("listitem")).toHaveLength(1);
  });

  it("doesn't ask sole traders how many owners", async () => {
    const draft = filledDraft();
    draft.businessType = "SoleTrader";
    render(<Live initial={{ step: 2, draft }} />);
    await act(async () => fireEvent.click(continueBtn()));
    expect(screen.queryByRole("radio", { name: "2" })).toBeNull();
  });

  it("shows document progress and per-file status", () => {
    render(<KybFlow wizard={fakeWizard({ step: 3, draft: filledDraft(), docRows: docRows("partial") })} onClose={() => {}} />);
    expect(screen.getByText("of 5 uploaded", { exact: false })).toBeTruthy();
    expect(screen.getAllByText("Uploaded").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("only allows submitting after confirming the declaration", () => {
    render(<Live initial={{ step: 4, draft: filledDraft(), docRows: docRows("done"), docsComplete: true }} />);
    const submit = screen.getByRole("button", { name: "Submit for review" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(submit.disabled).toBe(false);
  });

  it("jumps back to a section from the review screen", async () => {
    render(<Live initial={{ step: 4, draft: filledDraft(), docRows: docRows("done"), docsComplete: true }} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Edit activity" })));
    expect(heading().textContent).toBe("What does your business do?");
  });

  it("shows server errors from the wizard", () => {
    render(<KybFlow wizard={fakeWizard({ error: "Registration number already in use." })} onClose={() => {}} />);
    expect(screen.getByRole("alert").textContent).toContain("Registration number already in use.");
  });

  it("fails closed when the document checklist can't load", () => {
    render(<KybFlow wizard={fakeWizard({ step: 3, draft: filledDraft(), error: "Checklist unavailable." })} onClose={() => {}} />);
    expect(screen.getByRole("alert").textContent).toContain("We couldn’t load your document checklist");
    expect(screen.getByRole("button", { name: "Back to owners" })).toBeTruthy();
  });

  it("confirms before removing an owner", async () => {
    const draft = filledDraft();
    draft.associates.push({ ...draft.associates[0], id: "owner-2", firstName: "Brian", lastName: "Kamau" });
    render(<KybFlow wizard={fakeWizard({ step: 2, draft })} onClose={() => {}} initialScreen="owners" />);
    fireEvent.click(screen.getByRole("button", { name: /Brian Kamau/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Brian Kamau" }));
    expect(screen.getByRole("dialog", { name: "Remove Brian Kamau?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep owner" }));
    expect(screen.getByRole("button", { name: "Remove Brian Kamau" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Remove Brian Kamau?" })).toBeNull();
  });

  it("shows what compliance asked for while fixing a returned verification", () => {
    render(
      <KybFlow
        wizard={fakeWizard({ step: 3, draft: filledDraft(), docRows: docRows("done"), docsComplete: true })}
        onClose={() => {}}
        changesRequested={{
          notes: "Please send a recent bill.",
          findings: { items: [{ key: "poa", label: "Proof of business address", result: "fail", reason: "Too old." }] },
        }}
      />,
    );
    const notice = screen.getByRole("region", { name: "Compliance asked you to fix" });
    expect(notice.textContent).toContain("Proof of business address: Too old.");
    expect(notice.textContent).toContain("Please send a recent bill.");
  });

  it("explains what happens next after submitting", () => {
    render(<KybFlow wizard={fakeWizard({ submitted: true, submitOutcome: "submitted" })} onClose={() => {}} />);
    expect(screen.getByText("We may ask for more.")).toBeTruthy();
  });

  it("saves each screen on Continue and stays put if the save fails", async () => {
    const saveProgress = vi.fn(async () => true);
    render(<KybFlow wizard={fakeWizard({ draft: filledDraft(), saveProgress })} onClose={() => {}} />);
    await act(async () => fireEvent.click(continueBtn()));
    expect(saveProgress).toHaveBeenCalledWith("business");
    expect(heading().textContent).toBe("What does your business do?");

    cleanup();
    const failing = vi.fn(async () => false);
    render(<KybFlow wizard={fakeWizard({ draft: filledDraft(), saveProgress: failing, error: "Registration number is already registered." })} onClose={() => {}} />);
    await act(async () => fireEvent.click(continueBtn()));
    expect(failing).toHaveBeenCalledWith("business");
    expect(heading().textContent).toBe("Tell us about your business");
  });

  it("saves the address before moving to owners", async () => {
    const saveProgress = vi.fn(async () => true);
    render(<KybFlow wizard={fakeWizard({ step: 2, draft: filledDraft(), saveProgress })} onClose={() => {}} />);
    await act(async () => fireEvent.click(continueBtn()));
    expect(saveProgress).toHaveBeenCalledWith("address");
    expect(heading().textContent).toBe("Who owns the business?");
  });

  it("after a reload with business details saved, opens on activity", () => {
    const { rerender } = render(<KybFlow wizard={fakeWizard({ draft: filledDraft(), resumeVersion: 0 })} onClose={() => {}} />);
    expect(heading().textContent).toBe("Tell us about your business");
    rerender(<KybFlow wizard={fakeWizard({ draft: filledDraft(), resumeVersion: 1 })} onClose={() => {}} />);
    expect(heading().textContent).toBe("What does your business do?");
  });

  it("shows the backend's reason under the field, not a bare 'Validation error'", () => {
    render(
      <KybFlow
        wizard={fakeWizard({
          step: 1,
          draft: filledDraft(),
          serverFieldErrors: { website: "Website must be a full URL, e.g. https://company.com." },
          error: "Website: Website must be a full URL, e.g. https://company.com.",
        })}
        onClose={() => {}}
        initialScreen="activity"
      />,
    );
    const site = screen.getByRole("textbox", { name: "Website" });
    expect(site.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getAllByText(/Website must be a full URL/).length).toBe(2);
  });

  it("takes the user to the screen with the rejected field", async () => {
    vi.useFakeTimers();
    render(
      <KybFlow
        wizard={fakeWizard({ step: 1, draft: filledDraft(), serverFieldErrors: { registrationNumber: "Already registered." } })}
        onClose={() => {}}
        initialScreen="activity"
      />,
    );
    expect(heading().textContent).toBe("What does your business do?");
    await act(async () => {
      vi.runAllTimers();
    });
    expect(heading().textContent).toBe("Tell us about your business");
    expect(screen.getByText("Already registered.")).toBeTruthy();
    vi.useRealTimers();
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    render(<KybFlow wizard={fakeWizard()} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
