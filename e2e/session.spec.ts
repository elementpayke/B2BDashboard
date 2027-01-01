import { expect, test } from "@playwright/test";
import { calls, expire, lockNetwork, reset, signIn } from "./helpers";

test.beforeEach(reset);

test("signed out visitors are sent to sign-in", async ({ page }) => {
  await page.goto("/dashboard/transactions");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Ftransactions/);
});

test("tokens stay out of the page", async ({ page, context }) => {
  const bodies: string[] = [];
  page.on("response", async (r) => { if (r.url().includes("/api/auth/")) bodies.push(await r.text().catch(() => "")); });
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard/);
  const cookies = (await context.cookies()).filter((c) => c.name.startsWith("mboka_"));
  expect(cookies.map((c) => c.name)).toEqual(expect.arrayContaining(["mboka_at", "mboka_rt"]));
  expect(cookies.every((c) => c.httpOnly && c.sameSite !== "None")).toBe(true);
  expect(bodies.join()).not.toContain("fixture-access-token");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("fixture-");
});

test("a wrong password stays on sign-in", async ({ page }) => {
  await signIn(page, "wrong");
  await expect(page.getByRole("main").getByRole("alert")).not.toBeEmpty();
  expect((await calls()).map((c) => c.code)).toEqual([401]);
  await expect(page).toHaveURL(/\/login/);
});

test("the next link cannot leave the site", async ({ page }) => {
  const outside = await lockNetwork(page);
  await signIn(page, undefined, "?next=https://evil.example/phish");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  expect(new URL(page.url()).hostname).toBe("localhost");
  expect([...outside]).not.toContain("evil.example");
});

test("another site cannot post a sign-in", async ({ request }) => {
  const r = await request.post("/api/auth/login", { headers: { origin: "https://evil.example" }, data: { email: "a@example.com", password: "x" } });
  expect(r.status()).toBe(403);
  expect((await calls()).length).toBe(0);
});

test("the proxy refuses routes that are not on its list", async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard/);
  for (const path of ["/api/mboka/admin/orders", "/api/mboka/v1/../../admin/orders", "/api/mboka/internal/orders/create-and-route"]) {
    const status = await page.evaluate(async (p) => (await fetch(p)).status, path);
    expect([400, 403, 404], path).toContain(status);
  }
  expect((await calls()).filter((c) => /admin|internal/.test(c.path))).toEqual([]);
});

test("an expired session ends at sign-in, not on a broken page", async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard/);
  await expire();
  await page.reload();
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
});
