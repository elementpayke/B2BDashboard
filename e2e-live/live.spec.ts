import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "../e2e/helpers";

for (const path of ["/", "/login", "/signup", "/forgot-password"]) {
  test(`${path} works`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const answer = await page.goto(path, { waitUntil: "load" });
    expect(answer?.status()).toBe(200);
    await expectNoSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
}

test("the login form can be used", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("#login-email")).toBeEditable();
  await expect(page.locator("#login-password")).toBeEditable();
});

test("a stranger is sent to the login page", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("the API behind the dashboard answers, and refuses a stranger", async ({ request }) => {
  const answer = await request.get("/api/mboka/v1/deposit-account");
  expect([401, 403]).toContain(answer.status());
});

test("no secret reaches the browser", async ({ page }) => {
  const scripts: string[] = [];
  page.on("response", async (r) => {
    if (r.request().resourceType() === "script" && new URL(r.url()).origin === new URL(page.url() || r.url()).origin) scripts.push(await r.text().catch(() => ""));
  });
  await page.goto("/login", { waitUntil: "networkidle" });
  expect(scripts.length).toBeGreaterThan(0);
  const found = scripts.join("\n").match(/-----BEGIN [A-Z ]*PRIVATE KEY|sk_live_\w{8,}|AKIA[0-9A-Z]{16}|(?:SECRET|PRIVATE)_KEY["']?\s*[:=]\s*["'][^"']{12,}/);
  expect(found, "a secret is in the browser code").toBeNull();
});
