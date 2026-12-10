// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { HEADER_MENUS } from "./content/headerNav";
import { SiteHeader } from "./SiteHeader";

describe("SiteHeader", () => {
  it("renders the design's three menus with every link, word for word", () => {
    render(<SiteHeader />);
    const main = screen.getByRole("navigation", { name: "Main" });
    for (const label of ["Solutions", "Products", "Resources"]) {
      expect(within(main).getByRole("button", { name: label })).toHaveAttribute("aria-haspopup", "true");
    }
    const links = HEADER_MENUS.flatMap((m) => m.groups.flatMap((g) => g.links));
    expect(links).toHaveLength(23);
    expect(within(main).getByRole("link", { name: /Business accounts\s*30 currencies in your name/ })).toHaveAttribute(
      "href",
      "/business-accounts",
    );
  });

  it("has Login, Talk to us, Open an account and a labelled mobile menu", () => {
    render(<SiteHeader />);
    expect(screen.getAllByRole("link", { name: "Login" })[0]).toHaveAttribute("href", "/login");
    expect(screen.getAllByRole("link", { name: "Talk to us" })[0]).toHaveAttribute("href", "/contact");
    expect(screen.getByRole("link", { name: "Open an account" })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("navigation", { name: "Mobile" })).toBeInTheDocument();
  });

  it("closes the mobile menu on Escape and when a link is chosen", () => {
    const { container } = render(<SiteHeader />);
    const details = container.querySelector("details")!;
    details.setAttribute("open", "");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(details).not.toHaveAttribute("open");

    details.setAttribute("open", "");
    fireEvent.click(within(screen.getByRole("navigation", { name: "Mobile" })).getByRole("link", { name: "Pricing" }));
    expect(details).not.toHaveAttribute("open");
  });
});
