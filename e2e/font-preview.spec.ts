import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";

async function openWithDelayedKanji(page: Page) {
  // 自作のテストフォント。「絵」だけを四角形として描く。
  const fontPath = fileURLToPath(new URL("./fixtures/square-kanji.ttf", import.meta.url));
  const fontUrl = "https://fonts.gstatic.com/test/square-kanji.ttf";
  await page.route("https://**/*", (route) => route.abort());
  await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({
    contentType: "text/css",
    body: `@font-face {
      font-family: 'Mochiy Pop One';
      src: url('${fontUrl}');
      font-weight: 700;
      unicode-range: U+7D75;
    }`,
  }));
  const fontRequest = new Promise<Route>((resolve) => {
    void page.route(fontUrl, resolve);
  });
  await page.goto("./");
  await page.getByRole("button", { name: "ポップ" }).click();
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("あ\n絵");
  const route = await fontRequest;
  return {
    release: () => route.fulfill({ path: fontPath, headers: { "Access-Control-Allow-Origin": "*" } }),
    fail: () => route.abort(),
  };
}

// 未入力の見本は灰色なので、黒い文字があれば入力内容が描画されている。
function hasInputText(preview: Locator) {
  return preview.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d")!;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 16 && data[i + 3] > 240) return true;
    }
    return false;
  });
}

// テストフォントなら、2行目の中央にある矩形は黒一色になる。
function hasSquareGlyph(preview: Locator) {
  return preview.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d")!;
    const { width, height } = canvas;
    const { data } = ctx.getImageData(
      Math.floor(width * 0.375), Math.floor(height * 0.6875),
      Math.floor(width * 0.25), Math.floor(height * 0.125),
    );
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 16 || data[i + 3] < 240) return false;
    }
    return true;
  });
}

test("遅れて届いた漢字のフォントを完成プレビューとフォント一覧に反映する", async ({ page }) => {
  const font = await openWithDelayedKanji(page);
  const preview = page.getByLabel("完成プレビュー", { exact: true });
  const card = page.getByRole("button", { name: "ポップ" }).locator("canvas");

  await expect.poll(() => hasInputText(preview)).toBe(true);
  await expect.poll(() => hasInputText(card)).toBe(true);
  await font.release();
  await expect.poll(() => hasSquareGlyph(preview)).toBe(true);
  await expect.poll(() => hasSquareGlyph(card)).toBe(true);
});

test("読み込み中にフォントを切り替えても最後の選択を表示する", async ({ page }) => {
  const font = await openWithDelayedKanji(page);
  await page.getByRole("button", { name: "モダン" }).click();
  const preview = page.getByLabel("完成プレビュー", { exact: true });
  await expect.poll(() => hasInputText(preview)).toBe(true);
  const before = await preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await font.release();

  const card = page.getByRole("button", { name: "ポップ" }).locator("canvas");
  await expect.poll(() => hasSquareGlyph(card)).toBe(true);
  expect(await preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()) === before).toBe(true);
});

test("フォントを取得できなくても入力内容を表示する", async ({ page }) => {
  const font = await openWithDelayedKanji(page);
  await font.fail();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const preview = page.getByLabel("完成プレビュー", { exact: true });
  await expect.poll(() => hasInputText(preview)).toBe(true);
  expect(await hasSquareGlyph(preview)).toBe(false);
});

test("フォント配信が失敗しても、動く文字をSlackでプレビューして同じGIFを保存できる", async ({ page }) => {
  const font = await openWithDelayedKanji(page);
  await page.getByRole("button", { name: "動く文字", exact: true }).click();
  const slack = page.getByRole("region", { name: "プレビュー", exact: true });
  const input = page.getByRole("textbox", { name: "テキスト", exact: true });
  await input.fill("再入力\n絵");
  await expect(slack.getByRole("img", { name: "再入力\n絵", exact: true })).toHaveCount(4);
  await expect.poll(() => hasInputText(slack.locator("canvas").first())).toBe(true);
  await font.fail();
  const image = page.getByRole("region", { name: "プレビュー", exact: true }).locator("img[width='22']").first();
  await expect(image).toHaveAttribute("src", /^blob:/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "GIFをダウンロード" }).click();
  const bytes = await readFile(await (await download).path());
  const slackBytes = await image.evaluate(async (img: HTMLImageElement) =>
    Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
  expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
  expect(bytes.equals(Buffer.from(slackBytes))).toBe(true);
});
