import { expect, test, type Page } from "@playwright/test";

async function openEditor(page: Page) {
  const events: unknown[] = [];
  await page.route("**/event", async route => {
    const event: unknown = route.request().postDataJSON();
    const isPageOpen = typeof event === "object" && event !== null && "name" in event && event.name === "page_open";
    if (!isPageOpen) events.push(event);
    await route.fulfill({ status: 204 });
  });
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.route("https://*.ingest.us.sentry.io/**", route => route.abort());
  await page.route("https://static.cloudflareinsights.com/**", route => route.abort());
  await page.goto("./");
  return events;
}

// 履歴の重複判定に使うプロパティ順も確かめるため、JSON のまま読む。
function readHistory(page: Page) {
  return page.evaluate(() => localStorage.getItem("emoemo:emoji-history"));
}

test("PNG を保存すると、選んだ背景・色・フォントを1回だけ計測し、履歴に1件残す", async ({ page }) => {
  const events = await openEditor(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("OK");
  await button("赤").click();
  await button("明朝体").click();
  await button("透明").click();

  const download = page.waitForEvent("download");
  await button("PNGをダウンロード").click();
  await download;

  expect(await readHistory(page)).toBe(JSON.stringify([{
    kind: "image",
    frame: { text: "OK", fontFamily: "'Noto Serif JP'", textColor: "#EF4444" },
    background: "transparent",
  }]));
  await expect.poll(() => events).toEqual([
    { name: "font_changed", font_index: 2 },
    { name: "download_png", background: "transparent", color_index: 1, font_index: 2 },
  ]);
});

test("コマ送りを保存すると、背景・コマ数・テンポを1回だけ計測し、履歴に1件残す", async ({ page }) => {
  const events = await openEditor(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("コマ送り").click();
  await page.getByRole("textbox", { name: "1コマ目のテキスト" }).fill("ONE");
  await page.getByRole("textbox", { name: "2コマ目のテキスト" }).fill("TWO");
  await button("青").click();
  await button("はやい").click();

  const download = page.waitForEvent("download");
  await button("GIFをダウンロード").click();
  await download;

  expect(await readHistory(page)).toBe(JSON.stringify([{
    kind: "gif",
    frames: [
      { text: "ONE", fontFamily: "'Noto Sans JP'", textColor: "#000000" },
      { text: "TWO", fontFamily: "'Noto Sans JP'", textColor: "#3573E6" },
    ],
    frameDelay: 450,
    background: "white",
  }]));
  await expect.poll(() => events).toEqual([
    { name: "download_gif", background: "white", frame_count: 2, frame_delay: 450 },
  ]);
});

test("PNG の作成に失敗すると計測も履歴も残さず、もう一度押すと保存できる", async ({ page }) => {
  const events = await openEditor(page);
  const button = page.getByRole("button", { name: "PNGをダウンロード" });
  const error = page.getByText("ダウンロードできませんでした。もう一度試してね");
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("OK");
  await page.evaluate(() => {
    const prototype = HTMLCanvasElement.prototype;
    const original = Object.getOwnPropertyDescriptor(prototype, "toBlob");
    if (!original) throw new Error("Canvas の toBlob が見つかりません");
    prototype.toBlob = callback => {
      Object.defineProperty(prototype, "toBlob", original);
      callback(null);
    };
  });

  await button.click();

  await expect(error).toBeVisible();
  expect(await readHistory(page)).toBeNull();
  expect(events).toEqual([]);

  const download = page.waitForEvent("download");
  await button.click();
  await download;

  await expect(error).toBeHidden();
  expect(await readHistory(page)).toBe(JSON.stringify([{
    kind: "image",
    frame: { text: "OK", fontFamily: "'Noto Sans JP'", textColor: "#000000" },
    background: "white",
  }]));
  await expect.poll(() => events).toEqual([
    { name: "download_png", background: "white", color_index: 0, font_index: 0 },
  ]);
});
