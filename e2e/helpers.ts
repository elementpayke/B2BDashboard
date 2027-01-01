import { expect, type Page } from "@playwright/test";

const BACKEND = "http://127.0.0.1:8097";
export const calls = async (): Promise<{ method: string; path: string; code: number }[]> => (await fetch(`${BACKEND}/__calls`)).json();
export const reset = () => fetch(`${BACKEND}/__reset`, { method: "POST" });
export const expire = () => fetch(`${BACKEND}/__expire`, { method: "POST" });

/** The browser may talk to this test server only. Returns the hosts it tried to reach. */
export async function lockNetwork(page: Page): Promise<Set<string>> {
  const outside = new Set<string>();
  await page.route("**/*", (route) => {
    const { hostname, protocol } = new URL(route.request().url());
    if (["localhost", "127.0.0.1"].includes(hostname) || !protocol.startsWith("http")) return route.continue();
    outside.add(hostname);
    return route.abort();
  });
  return outside;
}

export async function signIn(page: Page, password = "correct horse battery", next = ""): Promise<void> {
  await page.goto(`/login${next}`);
  await page.locator("#login-email").fill("owner@mboka-fixture.com");
  await page.locator("#login-password").fill(password);
  await page.locator("#login-password").press("Enter");
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const wide = await page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= limit + 1) return [];
    return [...document.querySelectorAll("body *")]
      .filter((el) => el.getBoundingClientRect().right > limit + 1)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || "").trim().slice(0, 40)}"`);
  });
  expect(wide, "elements wider than the screen").toEqual([]);
}
