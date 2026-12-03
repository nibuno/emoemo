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
  await page.getByRole("textbox").fill("あ\n絵");
  const route = await fontRequest;
  await page.getByRole("button", { name: "ポップ" }).click();
  return () => route.fulfill({ path: fontPath, headers: { "Access-Control-Allow-Origin": "*" } });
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
  const releaseFont = await openWithDelayedKanji(page);
  const preview = page.getByLabel("プレビュー", { exact: true });
  const card = page.getByRole("button", { name: "ポップ" }).locator("canvas");

  await releaseFont();
  await expect.poll(() => hasSquareGlyph(preview)).toBe(true);
  await expect.poll(() => hasSquareGlyph(card)).toBe(true);
});

test("読み込み中にフォントを切り替えても最後の選択を表示する", async ({ page }) => {
  const releaseFont = await openWithDelayedKanji(page);
  await page.getByRole("button", { name: "モダン" }).click();
  await releaseFont();

  const card = page.getByRole("button", { name: "ポップ" }).locator("canvas");
  await expect.poll(() => hasSquareGlyph(card)).toBe(true);
  expect(await hasSquareGlyph(page.getByLabel("プレビュー", { exact: true }))).toBe(false);
});
