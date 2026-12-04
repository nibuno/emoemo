import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
  });
  await page.route("https://emoemo-proxy.nibuno.workers.dev/**", (route) => route.abort());
  await page.route("https://*.ingest.us.sentry.io/**", (route) => route.abort());
});

test("選んでいなければ OS の配色に合わせる", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.getByRole("button", { name: "ダークモード" })).toHaveAttribute("aria-pressed", "true");
});

test("切り替えた配色は再読み込みしても、ほかのページでも残る", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("./");
  const toggle = page.getByRole("button", { name: "ダークモード" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  // 選んだ配色は OS の設定より優先する
  await page.goto("./privacy.html");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.getByRole("button", { name: "ダークモード" }).click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});
