import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { COLOR_OPTIONS } from "../src/constants";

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
  await page.route("https://*.ingest.us.sentry.io/**", (route) => route.abort());

  await page.goto("./");
});

function inkCoverage(preview: Locator) {
  return preview.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("プレビューのピクセルを取得できません");
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    // 完成プレビューの左上は文字の外側。透明背景も扱えるよう、αも比較する。
    const [red, green, blue, alpha] = data;
    let inkPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      const difference = Math.max(
        Math.abs(data[i] - red), Math.abs(data[i + 1] - green),
        Math.abs(data[i + 2] - blue), Math.abs(data[i + 3] - alpha),
      );
      if (difference > 16) {
        inkPixels++;
      }
    }
    return inkPixels / (canvas.width * canvas.height);
  });
}

async function pressEdge(page: Page, button: Locator, edge: "top" | "right", inset: number) {
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  if (!box) throw new Error("ボタンの位置を取得できません");
  await button.hover();
  await page.mouse.move(
    box.x + (edge === "right" ? box.width - inset : box.width / 2),
    box.y + (edge === "top" ? inset : box.height / 2),
  );
  await page.mouse.down();
  // 押し込みの 70ms が終わったあと、同じ座標で離す。
  await page.waitForTimeout(120);
  await page.mouse.up();
}

test("ダウンロードボタンの上端を押して離しても保存できる", async ({ page }) => {
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("EDGE");
  const download = page.waitForEvent("download");
  await pressEdge(page, page.getByRole("button", { name: "PNGをダウンロード" }), "top", 1);
  expect((await download).suggestedFilename()).toBe("EDGE.png");
});

test("文字色の縁とホバーで広がった縁を押しても選択できる", async ({ page }) => {
  const colors = page.getByRole("group", { name: "文字色" });
  const red = colors.getByRole("button", { name: "赤", exact: true });
  await pressEdge(page, red, "right", 2);
  await expect(red).toHaveAttribute("aria-pressed", "true");
  const blue = colors.getByRole("button", { name: "青", exact: true });
  await pressEdge(page, blue, "right", -1);
  await expect(blue).toHaveAttribute("aria-pressed", "true");
});

test("フォントカードの右端を押して離しても選択できる", async ({ page }) => {
  const card = page.getByRole("button", { name: "丸ゴシック", exact: true });
  await pressEdge(page, card, "right", 1);
  await expect(card).toHaveAttribute("aria-pressed", "true");
});

for (const preset of [undefined, COLOR_OPTIONS[1]]) {
  test(`テキストを入力すると完成プレビューに文字が描かれる（${preset?.label ?? "既定色"}）`, async ({ page }) => {
    if (preset) {
      const color = page.getByRole("button", { name: preset.label, exact: true });
      await color.click();
      await expect(color).toHaveAttribute("aria-pressed", "true");
    }

    const placeholder = page.getByLabel("完成プレビュー（未入力）", { exact: true });
    await expect.poll(() => inkCoverage(placeholder)).toBeGreaterThan(0.01);
    const placeholderCoverage = await inkCoverage(placeholder);

    // 塗りつぶした四角は「未入力」より広い面積を占める。字形の細部はOSに任せる。
    await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("■");
    const preview = page.getByLabel("完成プレビュー", { exact: true });
    await expect.poll(() => inkCoverage(preview)).toBeGreaterThan(placeholderCoverage + 0.05);
  });
}

async function downloadImage(page: Page, buttonName: string, fileName: string) {
  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  const download = await pendingDownload;
  expect(download.suggestedFilename()).toBe(fileName);
  await expect(page.getByRole("button", { name: "保存しました", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: buttonName, exact: true })).toBeEnabled();
  return readFile(await download.path());
}

test("PNG ファイルをダウンロードできる", async ({ page }) => {
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("OK");
  const bytes = await downloadImage(page, "PNGをダウンロード", "OK.png");
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
});

test("2 コマを入力して GIF ファイルをダウンロードできる", async ({ page }) => {
  await page.getByRole("button", { name: "GIF", exact: true }).click();
  await page.getByRole("textbox", { name: "1コマ目のテキスト" }).fill("ONE");
  await page.getByRole("textbox", { name: "2コマ目のテキスト" }).fill("TWO");
  const bytes = await downloadImage(page, "GIFをダウンロード", "ONE.gif");
  expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
});

test("読み込み直後から保存形式の背景が選択中のボタンに揃う", async ({ page }) => {
  await page.reload({ waitUntil: "domcontentloaded" });
  const formats = page.getByRole("group", { name: "保存形式" });
  const { pill, button } = await formats.evaluate((group) => {
    const bounds = (selector: string) => {
      const element = group.querySelector(selector);
      if (!element) throw new Error(`保存形式に ${selector} がありません`);
      const { left, right } = element.getBoundingClientRect();
      return [left, right];
    };
    return { pill: bounds('[aria-hidden="true"]'), button: bounds('[aria-pressed="true"]') };
  });
  // 位置の再試行はしない。初回から揃っていることを確かめる。
  expect(pill[0]).toBeCloseTo(button[0], 0);
  expect(pill[1]).toBeCloseTo(button[1], 0);
});

test("空の PNG は読み上げで無効になり、Enter を押すと2秒間入力を案内する", async ({ page }) => {
  const button = page.getByRole("button", { name: "PNGをダウンロード" });
  const hint = page.getByRole("status").filter({ hasText: "テキストを入力してね" });
  await expect(button).toMatchAriaSnapshot('- button "PNGをダウンロード" [disabled]');
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
  let downloads = 0;
  page.on("download", () => { downloads++; });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(hint).toBeVisible();
  await expect(button).toHaveAccessibleDescription("テキストを入力してね");
  await page.clock.fastForward(1999);
  await expect(hint).toBeVisible();
  await page.clock.fastForward(1);
  await expect(hint).toHaveCount(0);
  expect(downloads).toBe(0);
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("OK");
  await expect(button).toBeEnabled();
});

test("GIF に空のコマがあれば、ボタンをクリックすると入力を案内する", async ({ page }) => {
  await page.getByRole("button", { name: "GIF", exact: true }).click();
  await page.getByRole("textbox", { name: "1コマ目のテキスト" }).fill("ONE");
  const button = page.getByRole("button", { name: "GIFをダウンロード" });
  await expect(button).toBeDisabled();
  // Playwright の有効状態チェックを省き、実際のポインタークリックを送る。
  await button.click({ force: true });
  await expect(button).toHaveAccessibleDescription("テキストを入力してね");
  await page.getByRole("textbox", { name: "2コマ目のテキスト" }).fill("TWO");
  await expect(button).toBeEnabled();
  await expect(button).toHaveAccessibleDescription("");
});

test.describe("動きを減らす設定", () => {
  test.use({ reducedMotion: "reduce" });

  test("保存形式を切り替えると、選択状態と入力欄が切り替わる", async ({ page }) => {
    const formats = page.getByRole("group", { name: "保存形式" });
    const png = formats.getByRole("button", { name: "PNG" });
    const gif = formats.getByRole("button", { name: "GIF" });
    await expect(png).toHaveAttribute("aria-pressed", "true");
    await gif.click();
    await expect(gif).toHaveAttribute("aria-pressed", "true");
    await expect(png).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("textbox", { name: "2コマ目のテキスト" })).toBeVisible();
    await png.click();
    await expect(png).toHaveAttribute("aria-pressed", "true");
    await expect(gif).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("textbox", { name: "テキスト", exact: true })).toBeVisible();
  });
});

test("選択肢のまとまりはそれぞれ1つのグループとして読み上げられる", async ({ page }) => {
  for (const name of ["保存形式", "文字色", "背景", "フォント"]) {
    await expect(page.getByRole("group", { name, exact: true })).toHaveCount(1);
  }
  await page.getByRole("button", { name: "GIF", exact: true }).click();
  await expect(page.getByRole("group", { name: "GIFのテンポ", exact: true })).toHaveCount(1);
});

async function fillFrames(page: Page, texts: string[]) {
  await page.getByRole("button", { name: "GIF", exact: true }).click();
  for (let index = 2; index < texts.length; index++) {
    await page.getByRole("button", { name: "＋ 追加" }).click();
  }
  for (const [index, text] of texts.entries()) {
    await page.getByRole("textbox", { name: `${index + 1}コマ目のテキスト` }).fill(text);
  }
}

async function frameTexts(page: Page) {
  return page.getByRole("textbox", { name: /コマ目のテキスト$/ }).evaluateAll(
    (textareas) => textareas.map((textarea) => (textarea as HTMLTextAreaElement).value),
  );
}

test("キーボードで削除ボタンに移動して削除すると、同じ位置のコマの入力欄にフォーカスが移る", async ({ page }) => {
  await fillFrames(page, ["A", "B", "C", "D"]);
  await page.getByRole("textbox", { name: "2コマ目のテキスト" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "2コマ目を削除" })).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await frameTexts(page)).toEqual(["A", "C", "D"]);
  await expect(page.getByRole("textbox", { name: "2コマ目のテキスト" })).toBeFocused();
});

test("末尾のコマを削除すると、一つ前のコマの入力欄にフォーカスが移る", async ({ page }) => {
  await fillFrames(page, ["A", "B", "C"]);
  await page.getByRole("button", { name: "3コマ目を削除" }).focus();
  await page.keyboard.press("Enter");
  expect(await frameTexts(page)).toEqual(["A", "B"]);
  await expect(page.getByRole("textbox", { name: "2コマ目のテキスト" })).toBeFocused();
  await expect(page.getByRole("button", { name: "2コマ目を削除" })).toBeDisabled();
});

function downloadButtonBottom(page: Page) {
  return page.getByRole("button", { name: /をダウンロード$/ })
    .evaluate((button) => button.getBoundingClientRect().bottom);
}

function switchBackToImage(page: Page) {
  return page.getByRole("group", { name: "保存形式" })
    .getByRole("button", { pressed: false }).click();
}

test("PC 幅で画像と GIF を往復してもダウンロードボタンの下端が揃う", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const fontBottom = await page.getByRole("group", { name: "フォント" })
    .evaluate((group) => group.getBoundingClientRect().bottom);
  await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(fontBottom, 0);
  await page.getByRole("button", { name: "GIF", exact: true }).click();
  await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(fontBottom, 0);
  await switchBackToImage(page);
  await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(fontBottom, 0);
});

test.describe("スマートフォン幅から開始", () => {
  test.use({ viewport: { width: 390, height: 900 } });

  test("GIF のまま PC 幅に広げてから画像に戻してもボタンが動かない", async ({ page }) => {
    await page.getByRole("button", { name: "GIF", exact: true }).click();
    const frame = page.getByRole("textbox", { name: "1コマ目のテキスト" });
    await frame.fill("OK");
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(frame).toBeFocused();
    const gifBottom = await downloadButtonBottom(page);
    await switchBackToImage(page);
    await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(gifBottom, 0);
  });
});
