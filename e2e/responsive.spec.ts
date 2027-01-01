import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, lockNetwork, reset, signIn } from "./helpers";

test.beforeEach(reset);

for (const path of ["/", "/login", "/signup", "/forgot-password", "/use-cases", "/exchange-rates"]) {
  test(`${path} fits the screen`, async ({ page }) => {
    await lockNetwork(page);
    const answer = await page.goto(path);
    expect(answer?.status()).toBe(200);
    await expectNoSidewaysScroll(page);
  });
}

test("the dashboard opens and fits the screen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await lockNetwork(page);
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.waitForLoadState("networkidle");
  await expectNoSidewaysScroll(page);
  expect(errors).toEqual([]);
});
