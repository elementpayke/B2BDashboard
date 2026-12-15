// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HEADER_MENUS } from "./content/headerNav";
import { DesignContent } from "./DesignContent";
import { DESIGN_PAGES, designFaq, findDesignPage, isKnownPath } from "./designPages";

// The whole-site checks render every design page (77) in jsdom; under the
// full suite that can exceed vitest's 5s default.
const SITE_WIDE_MS = 30_000;

describe("design pages", () => {
  it("covers every page the site header links to", () => {
    const headerPaths = HEADER_MENUS.flatMap((m) => m.groups.flatMap((g) => g.links.map((l) => l.href)));
    for (const path of [...headerPaths, "/contact", "/login"]) expect(isKnownPath(path), path).toBe(true);
  });

  it("has a title, description and exactly one H1 per page", () => {
    for (const page of DESIGN_PAGES) {
      expect(page.title, page.slug).toBeTruthy();
      expect(page.description, page.slug).toBeTruthy();
      const { container, unmount } = render(<DesignContent nodes={page.main} ctx={{ isKnownPath }} />);
      expect(container.querySelectorAll("h1"), page.slug).toHaveLength(1);
      unmount();
    }
  }, SITE_WIDE_MS);

  it("never renders a link to a page this app doesn't serve", () => {
    for (const page of DESIGN_PAGES) {
      const { container, unmount } = render(<DesignContent nodes={page.main} ctx={{ isKnownPath }} />);
      for (const a of container.querySelectorAll("a[href^='/']")) {
        expect(isKnownPath(a.getAttribute("href")!), `${page.slug} → ${a.getAttribute("href")}`).toBe(true);
      }
      unmount();
    }
  }, SITE_WIDE_MS);

  it("renders no dt/dd/p nested inside another dt/dd/p", () => {
    for (const page of DESIGN_PAGES) {
      const { container, unmount } = render(<DesignContent nodes={page.main} ctx={{ isKnownPath }} />);
      expect(container.querySelector("dt dt, dt dd, dd dt, dd dd, p p, p div"), page.slug).toBeNull();
      unmount();
    }
  }, SITE_WIDE_MS);

  it("reads the design's FAQ for structured data", () => {
    const faq = designFaq(findDesignPage("for-ecommerce")!);
    expect(faq.length).toBeGreaterThan(0);
    for (const q of faq) {
      expect(q.question).not.toContain("+");
      expect(q.answer.length).toBeGreaterThan(10);
    }
  });

  it("leads every talk-to-us band with an Open an account tile", () => {
    const page = DESIGN_PAGES.find((p) => JSON.stringify(p.main).includes('"c":"t1"'))!;
    const { container } = render(<DesignContent nodes={page.main} ctx={{ isKnownPath }} />);
    const first = container.querySelector("a[href='/signup']");
    expect(first?.textContent).toContain("Open an account");
  });

  it("gives every in-page #link a target on the same page", () => {
    for (const page of DESIGN_PAGES) {
      const { container, unmount } = render(<DesignContent nodes={page.main} ctx={{ isKnownPath }} />);
      for (const a of container.querySelectorAll("a[href^='#']")) {
        const id = a.getAttribute("href")!.slice(1);
        expect(container.querySelector(`[id="${id}"]`), `${page.slug} → #${id}`).not.toBeNull();
      }
      unmount();
    }
  }, SITE_WIDE_MS);

  it("treats live payout pages as known and unknown design links as not", () => {
    expect(isKnownPath("/payouts/kenya")).toBe(true);
    expect(isKnownPath("/send-money-to-kenya")).toBe(true);
    expect(isKnownPath("/fr/paiements-senegal")).toBe(true);
    expect(isKnownPath("/send-money-to-narnia")).toBe(false);
    expect(isKnownPath("/blog/virtual-dollar-card-what-to-look-for")).toBe(true);
    expect(isKnownPath("/blog/not-a-post")).toBe(false);
  });
});

describe("design page structured data", () => {
  it("emits WebPage on every page and FinancialProduct on product pages", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { DesignPageView } = await import("./DesignPageView");
    const types = (slug: string) => {
      const html = renderToStaticMarkup(<DesignPageView page={findDesignPage(slug)!} />);
      return [...html.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]);
    };
    expect(types("about")).toContain("WebPage");
    expect(types("about")).not.toContain("FinancialProduct");
    expect(types("virtual-cards")).toEqual(expect.arrayContaining(["WebPage", "FinancialProduct", "BreadcrumbList"]));
  });
});
