import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NON_SITE_ROUTES, THEME_INIT_SCRIPT } from "./theme";

/** Public-site routes in app/ (homepage sections, SEO pages). */
const SITE_ROUTES = ["[slug]", "accounts", "blog", "compare", "exchange-rates", "fr", "pay", "payouts", "use-cases"];

describe("site theme", () => {
  it("classifies every top-level route as public site or not", () => {
    const appDir = join(process.cwd(), "app");
    const routes = readdirSync(appDir).filter(
      (n) => statSync(join(appDir, n)).isDirectory() && !n.startsWith("(") && !n.startsWith("_") && !n.includes("."),
    );
    const classified = new Set<string>([...SITE_ROUTES, ...NON_SITE_ROUTES]);
    expect(routes.filter((r) => !classified.has(r))).toEqual([]);
  });

  it("the before-paint script themes public pages only", () => {
    const run = (pathname: string, stored: string | null, prefersDark: boolean) => {
      const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
      new Function("location", "localStorage", "matchMedia", "document", THEME_INIT_SCRIPT)(
        { pathname },
        { getItem: () => stored },
        () => ({ matches: prefersDark }),
        { documentElement: root },
      );
      return root.dataset.theme;
    };
    expect(run("/", "dark", false)).toBe("dark");
    expect(run("/pricing", null, true)).toBe("dark");
    expect(run("/pricing", null, false)).toBe("light");
    expect(run("/fr/paiements-senegal", "light", true)).toBe("light");
    expect(run("/dashboard", "dark", true)).toBeUndefined();
    expect(run("/login", "dark", true)).toBeUndefined();
    expect(run("/dashboardx", "dark", false)).toBe("dark");
  });
});
