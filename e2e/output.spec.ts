import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // OS のフォントで描画し、Google Fonts の配信状況に依存しないようにする。
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());

  // 本番ビルドを検証するので .env.production のエンドポイントが焼き込まれている。
  // アプリ自身のオプトアウト経路を使い、計測ビーコンを組み立てさせない。
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
  });
  // 自動スタイルなど、他に本番へ出ていく通信が増えたときの歯止め。
  await page.route("https://emoemo-proxy.nibuno.workers.dev/**", (route) => route.abort());

  await page.goto("./");
});

test("テキストを入力すると完成プレビューに文字が描かれる", async ({ page }) => {
  await page.getByRole("textbox").fill("OK");
  const preview = page.getByLabel("プレビュー", { exact: true });

  // 未入力時のグレーの文字と白背景を除き、黒い文字が面積の 1% を超えること。
  await expect.poll(() => preview.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("プレビューのピクセルを取得できません");
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let inkPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 64 && data[i + 1] < 64 && data[i + 2] < 64 && data[i + 3] > 128) {
        inkPixels++;
      }
    }
    return inkPixels / (canvas.width * canvas.height);
  })).toBeGreaterThan(0.01);
});

async function downloadImage(page: Page, buttonName: string, fileName: string) {
  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  const download = await pendingDownload;
  expect(download.suggestedFilename()).toBe(fileName);
  return readFile(await download.path());
}

test("画像を PNG ファイルとしてダウンロードできる", async ({ page }) => {
  await page.getByRole("textbox").fill("OK");
  const bytes = await downloadImage(page, "画像をダウンロード", "OK.png");
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
});

test("2 コマを入力して GIF ファイルをダウンロードできる", async ({ page }) => {
  await page.getByRole("button", { name: "GIF", exact: true }).click();
  await page.getByRole("textbox", { name: "1コマ目のテキスト" }).fill("ONE");
  await page.getByRole("textbox", { name: "2コマ目のテキスト" }).fill("TWO");
  const bytes = await downloadImage(page, "GIFをダウンロード", "ONE.gif");
  expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
});
