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

test("切り替えた直後から、ボタンも新しい配色で描かれる", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("./");
  const surprise = page.getByRole("button", { name: /おまかせ/ });
  const backgroundOf = () => surprise.evaluate((el) => getComputedStyle(el.querySelector(".spring-press")!).backgroundColor);

  // transition が残っていると、押した直後のボタンはまだ白に近い途中の色になる
  const early = await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('button[aria-label="ダークモード"]')!.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const button = [...document.querySelectorAll("button")].find((el) => el.textContent?.includes("おまかせ"))!;
    return getComputedStyle(button.querySelector(".spring-press")!).backgroundColor;
  });
  await page.waitForTimeout(300);
  expect(early).toBe(await backgroundOf());
});

test("ほかのタブで選び直した配色に合わせる", async ({ context }) => {
  const app = await context.newPage();
  const privacy = await context.newPage();
  await app.emulateMedia({ colorScheme: "light" });
  await privacy.emulateMedia({ colorScheme: "light" });
  await app.goto("./");
  await privacy.goto("./privacy.html");

  await privacy.getByRole("button", { name: "ダークモード" }).click();
  await expect(app.locator("html")).toHaveClass(/\bdark\b/);
  await expect(app.getByRole("button", { name: "ダークモード" })).toHaveAttribute("aria-pressed", "true");
});
