// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FaqSection } from "./FaqSection";

const ENTRIES = [
  { question: "What is Mboka?", answer: "A business account." },
  { question: "Does Mboka have an API?", answer: "Use ElementPay." },
];

describe("FaqSection", () => {
  it("renders a labelled region with every question and answer in the HTML", () => {
    render(<FaqSection entries={ENTRIES} title="Questions" />);
    expect(screen.getByRole("region", { name: "Questions" })).toBeInTheDocument();
    for (const e of ENTRIES) {
      expect(screen.getByText(e.question)).toBeInTheDocument();
      expect(screen.getByText(e.answer)).toBeInTheDocument();
    }
  });

  it("opens only the first answer by default", () => {
    const { container } = render(<FaqSection entries={ENTRIES} />);
    const details = container.querySelectorAll("details");
    expect(details[0]).toHaveAttribute("open");
    expect(details[1]).not.toHaveAttribute("open");
  });

  it("emits FAQPage structured data matching the visible copy", () => {
    const { container } = render(<FaqSection entries={ENTRIES} />);
    const json = JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(json["@type"]).toBe("FAQPage");
    expect(json.mainEntity.map((q: { name: string }) => q.name)).toEqual(ENTRIES.map((e) => e.question));
  });
});
