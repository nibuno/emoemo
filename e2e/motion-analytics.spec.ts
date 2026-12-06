import { expect, test } from "@playwright/test";

test("動く文字への切り替え、提案の適用、保存時に選んでいた動きを数える", async ({ page }) => {
  const events: unknown[] = [];
  await page.route("**/event", async route => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.route("**/suggest", route => route.fulfill({
    json: { colorIndex: 1, fontIndex: 2, motion: "bow" },
  }));
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://*.ingest.us.sentry.io/**", route => route.abort());
  await page.route("https://static.cloudflareinsights.com/**", route => route.abort());
  await page.goto("./");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("動く文字").click();
  await button("動く文字").click();
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("ありがとう");
  await page.getByRole("button", { name: /おまかせ/ }).click();
  await expect(button("ぺこり")).toHaveAttribute("aria-pressed", "true");
  await button("ちらっ").click();
  const download = page.waitForEvent("download");
  await button("GIFをダウンロード").click();
  await download;
  await expect.poll(() => events.filter(e => (e as { name: string }).name !== "page_open")).toEqual([
    { name: "motion_open" },
    { name: "auto_style_used", color_index: 1, font_index: 2, motion_applied: true },
    { name: "download_motion_gif", background: "white", motion: "peek" },
  ]);
});
