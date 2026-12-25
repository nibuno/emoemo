import { expect, test } from "@playwright/test";

// Chrome 92 以前と Safari 15.3 以前には Object.hasOwn がない。
// 最初の描画で呼ぶと、画面が何も出ないまま落ちる（Sentry EMOEMO-2）。
test("Object.hasOwn がないブラウザでも、画面を表示して動く文字を選べる", async ({ page }) => {
  await page.route("https://*.ingest.us.sentry.io/**", (route) => route.abort());
  await page.route("https://static.cloudflareinsights.com/**", (route) => route.abort());
  await page.route("**/event", (route) => route.fulfill({ status: 204 }));
  await page.addInitScript(() => {
    Reflect.deleteProperty(Object, "hasOwn");
    // 背景の設定は、保存済みの値があるときだけ検証する。その経路も通す。
    localStorage.setItem("emoemo:background", "dark");
  });
  await page.goto("./");
  expect(await page.evaluate(() => "hasOwn" in Object)).toBe(false);
  await expect(page.getByRole("textbox", { name: "テキスト", exact: true })).toBeVisible();
  // 復元に失敗しても例外は握りつぶされて「白」になるので、選択状態で確かめる。
  const background = page.getByRole("group", { name: "背景", exact: true });
  await expect(background.getByRole("button", { name: "黒", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "動く文字", exact: true }).click();
  await page.getByRole("button", { name: "ぺこり", exact: true }).click();
  await expect(page.getByRole("button", { name: "ぺこり", exact: true })).toHaveAttribute("aria-pressed", "true");
});
