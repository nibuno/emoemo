import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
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

function inkMetrics(preview: Locator) {
  return preview.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("プレビューのピクセルを取得できません");
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    // 完成プレビューの左上は文字の外側。透明背景も扱えるよう、αも比較する。
    const [red, green, blue, alpha] = data;
    let inkPixels = 0;
    let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
    for (let i = 0; i < data.length; i += 4) {
      const difference = Math.max(
        Math.abs(data[i] - red), Math.abs(data[i + 1] - green),
        Math.abs(data[i + 2] - blue), Math.abs(data[i + 3] - alpha),
      );
      if (difference > 16) {
        inkPixels++;
        const x = (i / 4) % canvas.width;
        const y = Math.floor(i / 4 / canvas.width);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    return {
      coverage: inkPixels / (canvas.width * canvas.height),
      width: Math.max(0, right - left + 1),
      height: Math.max(0, bottom - top + 1),
    };
  });
}

async function inkCoverage(preview: Locator) {
  return (await inkMetrics(preview)).coverage;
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
  expect((await download).suggestedFilename()).toBe("edge.png");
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
  const bytes = await downloadImage(page, "PNGをダウンロード", "ok.png");
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
});

test("漢字の読みから名前を作り、手で直せる", async ({ page }) => {
  const text = page.getByRole("textbox", { name: "テキスト", exact: true });
  const name = page.getByRole("textbox", { name: "絵文字の名前", exact: true });

  await text.fill("確認中");
  await expect(name).toHaveValue("kakuninchuu");
  await downloadImage(page, "PNGをダウンロード", "kakuninchuu.png");
  await text.fill("LGTMは最高");
  await expect(name).toHaveValue("lgtmhasaikou");
  await text.fill("㊗️おめでとう");
  await expect(name).toHaveValue("shukuomedetou");

  await name.fill("saikou");
  await downloadImage(page, "PNGをダウンロード", "saikou.png");
});

test("漢字がなければ読みのモデルを読み込まない", async ({ page }) => {
  let requests = 0;
  page.on("request", (request) => { if (/yomi[^/]*\.bin/.test(request.url())) requests++; });
  // 画面を開いた時点の読み込みも数えるため、監視を始めてから開き直す
  await page.reload();
  const text = page.getByRole("textbox", { name: "テキスト", exact: true });
  await text.fill("りょうかい");
  await expect(page.getByRole("textbox", { name: "絵文字の名前", exact: true })).toHaveValue("ryoukai");
  expect(requests).toBe(0);
  await text.fill("了解");
  await expect.poll(() => requests).toBe(1);
});

test("PC 幅で長い名前を入れても、右カラムが広がらず、入力中は全文を読める", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const column = page.getByRole("region", { name: "できあがり" });
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("OK");
  const before = await column.boundingBox();
  await page.getByRole("textbox", { name: "絵文字の名前", exact: true }).fill("w".repeat(40));
  const note = page.getByText(`ファイル名 ${"w".repeat(40)}.png`, { exact: true });
  await expect(note).toBeVisible();
  expect(await column.boundingBox()).toEqual(before);
  expect(await note.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test("読みのモデルを読み込めないときは、名前を手で入れられる", async ({ page }) => {
  const text = page.getByRole("textbox", { name: "テキスト", exact: true });
  const name = page.getByRole("textbox", { name: "絵文字の名前", exact: true });

  await page.route(/yomi[^/]*\.bin/, (route) => route.abort());
  await text.fill("りょうかい");
  await expect(name).toHaveValue("ryoukai");

  // 漢字の読みが分からないので名前を空にし、入力した文字のままで保存する
  await text.fill("確認中");
  await expect(page.getByText("英小文字・数字・_・- のみ")).toBeVisible();
  await expect(name).toHaveValue("");
  await downloadImage(page, "PNGをダウンロード", "確認中.png");

  await name.fill("Kakunin Chu");
  await expect(page.getByText("ファイル名 kakunin_chu.png", { exact: true })).toBeVisible();
  await downloadImage(page, "PNGをダウンロード", "kakunin_chu.png");

  // テキストを変えたら、名前はテキストから作り直す。元のテキストに戻しても手で入れた名前は戻らない
  await text.fill("おわり");
  await expect(name).toHaveValue("owari");
  const failed = page.waitForEvent("requestfailed", (request) => /yomi[^/]*\.bin/.test(request.url()));
  await text.fill("確認中");
  await failed;
  await expect(page.getByText("英小文字・数字・_・- のみ")).toBeVisible();
  await expect(name).toHaveValue("");

  // 同じテキストを入れ直しても、読み込みをやり直し、その間は案内を出す
  await text.fill("");
  let resume = () => {};
  const paused = new Promise<void>((resolve) => { resume = resolve; });
  await page.route(/yomi[^/]*\.bin/, async (route) => {
    await paused;
    await route.continue();
  });
  await text.fill("確認中");
  await expect(page.getByText("漢字の読みを調べています", { exact: true })).toBeVisible();
  resume();
  await expect(name).toHaveValue("kakuninchuu");
});

test("2 コマを入力して GIF ファイルをダウンロードできる", async ({ page }) => {
  await page.getByRole("button", { name: "コマ送り", exact: true }).click();
  await page.getByRole("textbox", { name: "1コマ目のテキスト" }).fill("ONE");
  await page.getByRole("textbox", { name: "2コマ目のテキスト" }).fill("TWO");
  const bytes = await downloadImage(page, "GIFをダウンロード", "one.gif");
  expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
});

test("読み込み直後からつくり方の背景が選択中のボタンに揃う", async ({ page }) => {
  await page.reload({ waitUntil: "domcontentloaded" });
  const formats = page.getByRole("group", { name: "つくり方" });
  const { pill, button } = await formats.evaluate((group) => {
    const bounds = (selector: string) => {
      const element = group.querySelector(selector);
      if (!element) throw new Error(`つくり方に ${selector} がありません`);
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
  await page.getByRole("button", { name: "コマ送り", exact: true }).click();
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

  test("つくり方を切り替えると、選択状態と入力欄が切り替わる", async ({ page }) => {
    const formats = page.getByRole("group", { name: "つくり方" });
    const png = formats.getByRole("button", { name: "ひとこと" });
    const gif = formats.getByRole("button", { name: "コマ送り" });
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
  for (const name of ["つくり方", "文字色", "背景", "フォント"]) {
    await expect(page.getByRole("group", { name, exact: true })).toHaveCount(1);
  }
  await page.getByRole("button", { name: "コマ送り", exact: true }).click();
  await expect(page.getByRole("group", { name: "GIFのテンポ", exact: true })).toHaveCount(1);
});

async function fillFrames(page: Page, texts: string[]) {
  await page.getByRole("button", { name: "コマ送り", exact: true }).click();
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
  return page.getByRole("group", { name: "つくり方" })
    .getByRole("button", { name: "ひとこと", exact: true }).click();
}

test("PC 幅で画像と GIF を往復してもダウンロードボタンの下端が揃う", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const fontBottom = await page.getByRole("group", { name: "フォント" })
    .evaluate((group) => group.getBoundingClientRect().bottom);
  await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(fontBottom, 0);
  await page.getByRole("button", { name: "コマ送り", exact: true }).click();
  await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(fontBottom, 0);
  await switchBackToImage(page);
  await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(fontBottom, 0);
});

test.describe("スマートフォン幅から開始", () => {
  test.use({ viewport: { width: 390, height: 900 } });

  test("GIF のまま PC 幅に広げてから画像に戻してもボタンが動かない", async ({ page }) => {
    await page.getByRole("button", { name: "コマ送り", exact: true }).click();
    const frame = page.getByRole("textbox", { name: "1コマ目のテキスト" });
    await frame.fill("OK");
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(frame).toBeFocused();
    const gifBottom = await downloadButtonBottom(page);
    await switchBackToImage(page);
    await expect.poll(() => downloadButtonBottom(page)).toBeCloseTo(gifBottom, 0);
  });
});

for (const effect of ["ぴょんぴょん", "ふるふる", "ぺこり", "ちらっ", "どん！", "くるん", "すーっ", "すやすや"]) {
  test(`${effect}がSlackの両テーマで動き、同じGIFを保存できる`, async ({ page }) => {
    // 長く静止する動きもあるので、短いコマを見逃さない間隔で比較する。
    const sampling = { intervals: [35] };
    const motion = page.getByRole("group", { name: "動きの種類", exact: true });
    await expect(motion).toHaveCount(0);
    const input = page.getByRole("textbox", { name: "テキスト", exact: true });
    await input.fill("やった");
    await expect(motion).toHaveCount(0);
    await page.getByRole("button", { name: "動く文字", exact: true }).click();
    await expect(motion.getByRole("button", { name: "ぴょんぴょん" })).toHaveAttribute("aria-pressed", "true");
    const choice = motion.getByRole("button", { name: effect, exact: true });
    const thumbnail = choice.locator("canvas");
    await expect.poll(() => inkCoverage(thumbnail), sampling).toBeGreaterThan(0);
    const thumbnailStill = await thumbnail.screenshot();
    await expect.poll(async () => thumbnailStill.equals(await thumbnail.screenshot()), sampling).toBe(false);
    await expect(choice).toHaveAttribute("aria-pressed", String(effect === "ぴょんぴょん"));
    await choice.click();
    await expect(input).toHaveValue("やった");
    const preview = page.getByRole("img", { name: "完成プレビュー", exact: true });
    const pixels = () => preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    const firstPose = await pixels();
    await expect.poll(async () => (await pixels()) !== firstPose, sampling).toBe(true);
    const slack = page.getByRole("region", { name: "プレビュー", exact: true }).getByAltText("やった");
    await expect(slack).toHaveCount(4);
    await expect(slack.first()).toHaveAttribute("src", /^blob:/);
    const url = await slack.first().evaluate((img: HTMLImageElement) => img.src);
    for (const img of await slack.all()) await expect(img).toHaveAttribute("src", url);

    const reaction = slack.nth(1);
    const still = await reaction.screenshot();
    await expect.poll(async () => still.equals(await reaction.screenshot()), sampling).toBe(false);

    const bytes = await downloadImage(page, "GIFをダウンロード", "yatta.gif");
    expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
    expect([bytes.readUInt16LE(6), bytes.readUInt16LE(8)]).toEqual([128, 128]);
    const previewBytes = await slack.first().evaluate(async (img: HTMLImageElement) =>
      Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
    expect(bytes.equals(Buffer.from(previewBytes))).toBe(true);

    await page.getByRole("button", { name: "プレビューを止める" }).click();
    await expect(slack.first()).toHaveAttribute("src", /^data:image\/png/);
    const poster = await slack.first().evaluate((img: HTMLImageElement) => img.src);
    for (const img of await slack.all()) await expect(img).toHaveAttribute("src", poster);
    const paused = await pixels();
    await page.waitForTimeout(950); // 最長の先頭コマ（850ms）を越えても進まない。
    expect((await pixels()) === paused).toBe(true);
    await page.getByRole("button", { name: "ひとこと", exact: true }).click();
    await expect(input).toHaveValue("やった");
    await expect(page.getByRole("button", { name: "PNGをダウンロード" })).toBeEnabled();
  });
}

test("透明な「すーっ」は、移動中も枠内に収まり、最後は背景に残像を残さない", async ({ page }) => {
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("いや\nいや");
  await page.getByRole("button", { name: "透明", exact: true }).click();
  await page.getByRole("button", { name: "動く文字", exact: true }).click();
  await page.getByRole("button", { name: "すーっ", exact: true }).click();
  const img = page.getByRole("region", { name: "プレビュー", exact: true }).locator("img[width='22']").first();
  await expect(img).toHaveAttribute("src", /^blob:/);
  const { frames, firstFrame } = await img.evaluate(async (element: HTMLImageElement) => {
    const data = await (await fetch(element.src)).arrayBuffer();
    const decoder = new ImageDecoder({ type: "image/gif", data });
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack!.frameCount;
    const ctx = new OffscreenCanvas(128, 128).getContext("2d")!;
    const frames = [];
    let firstFrame: number[] = [];
    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      ctx.clearRect(0, 0, 128, 128);
      ctx.drawImage(image, 0, 0);
      image.close();
      const pixels = ctx.getImageData(0, 0, 128, 128).data;
      if (i === 0) firstFrame = Array.from(pixels);
      let ink = 0;
      let touchesEdge = false;
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          if (!pixels[(y * 128 + x) * 4 + 3]) continue;
          ink++;
          if (x === 0 || y === 0 || x === 127 || y === 127) touchesEdge = true;
        }
      }
      frames.push({ ink, touchesEdge });
    }
    decoder.close();
    return { frames, firstFrame };
  });
  expect(frames.length).toBeGreaterThan(2);
  expect(frames.every(frame => !frame.touchesEdge)).toBe(true);
  expect(frames.slice(0, -1).every(frame => frame.ink > 0)).toBe(true);
  expect(frames.at(-1)?.ink).toBe(0);

  // OS の設定を開いたまま切り替えると、Slack 欄は保存 GIF の先頭コマで止まる。
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByRole("button", { name: "プレビューを再生" })).toBeVisible();
  await expect(img).toHaveAttribute("src", /^data:image\/png/);
  const poster = await img.evaluate(async (element: HTMLImageElement) => {
    await element.decode();
    const ctx = new OffscreenCanvas(128, 128).getContext("2d")!;
    ctx.drawImage(element, 0, 0);
    return Array.from(ctx.getImageData(0, 0, 128, 128).data);
  });
  expect(Buffer.from(poster).equals(Buffer.from(firstFrame))).toBe(true);
});

test.describe("高解像度の完成プレビュー", () => {
  test.use({ deviceScaleFactor: 2, reducedMotion: "reduce" });

  test("中央のふるふるはひとことと同じ寸法で、ぴょんぴょんは縦横比を保つ", async ({ page }) => {
    await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("いや\nいや");
    const preview = page.getByLabel("完成プレビュー", { exact: true });
    const before = await inkMetrics(preview);
    expect(before.coverage).toBeGreaterThan(0.01);
    await page.getByRole("button", { name: "動く文字", exact: true }).click();
    await page.getByRole("button", { name: "ふるふる", exact: true }).click();
    await expect(preview).toHaveCSS("width", "192px");
    await expect(preview).toHaveJSProperty("width", 384);
    await expect(preview).toHaveJSProperty("height", 384);
    const shake = await inkMetrics(preview);
    expect([shake.width, shake.height]).toEqual([before.width, before.height]);
    const bounce = page.getByRole("button", { name: "ぴょんぴょん", exact: true });
    await expect(bounce.locator("canvas")).toHaveJSProperty("width", 72);
    await bounce.click();
    // 跳ぶ余白を縦横に同じ割合で取り、文字の形を保つ。
    const jump = await inkMetrics(preview);
    // ピクセルへの丸めと、拡縮で輪郭に付くアンチエイリアスを許容する。
    expect(Math.abs(jump.width - before.width * 0.9)).toBeLessThanOrEqual(2);
    expect(Math.abs(jump.height - before.height * 0.9)).toBeLessThanOrEqual(2);
  });
});

test("3つのつくり方を切り替えても、入力したコマと選んだ動きを保持する", async ({ page }) => {
  const modes = page.getByRole("group", { name: "つくり方", exact: true });
  await fillFrames(page, ["お", "祝い"]);
  await modes.getByRole("button", { name: "動く文字", exact: true }).click();
  const choice = page.getByRole("button", { name: "くるん", exact: true });
  await choice.click();
  await modes.getByRole("button", { name: "ひとこと" }).click();
  await expect(page.getByRole("textbox", { name: "テキスト", exact: true })).toHaveValue("お");
  await expect(choice).toHaveCount(0);
  await modes.getByRole("button", { name: "コマ送り" }).click();
  expect(await frameTexts(page)).toEqual(["お", "祝い"]);
  await modes.getByRole("button", { name: "動く文字", exact: true }).click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
});

test("動く文字を開けば入力前に8種類の見本を比べられ、入力と削除で表示が切り替わる", async ({ page }) => {
  await page.getByRole("button", { name: "動く文字", exact: true }).click();
  const input = page.getByRole("textbox", { name: "テキスト", exact: true });
  const samples = page.getByRole("group", { name: "動きの見本", exact: true });
  await expect(samples.locator("canvas")).toHaveCount(8);
  await samples.getByRole("button", { name: "ぺこり" }).click();
  await expect(page.getByRole("img", { name: "動きの見本「感謝」" })).toBeVisible();
  const slack = page.getByRole("region", { name: "プレビュー", exact: true });
  await expect(slack.getByAltText("感謝")).toHaveCount(4);
  await expect(input).toHaveValue("");
  const download = page.getByRole("button", { name: "GIFをダウンロード" });
  await expect(download).toBeDisabled();

  await input.fill("ありがとう");
  await expect(slack.getByAltText("ありがとう")).toHaveCount(4);
  await expect(download).toBeEnabled();
  await input.fill(" ");
  await expect(samples.getByRole("button", { name: "ぺこり" })).toHaveAttribute("aria-pressed", "true");
  await expect(slack.getByAltText("感謝")).toHaveCount(4);
  await expect(download).toBeDisabled();
});

test("動く文字のおまかせは色・フォント・動きを一緒に適用し、手でも選び直せる", async ({ page }) => {
  await page.route("**/suggest", route => route.fulfill({
    json: { colorIndex: 4, fontIndex: 1, motion: "bow", reason: "感謝を伝えるおじぎ" },
  }));
  await page.getByRole("button", { name: "動く文字", exact: true }).click();
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("ありがとう");
  await page.getByRole("button", { name: "AIにおまかせ" }).click();
  for (const name of ["緑", "丸ゴシック", "ぺこり"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  }
  const bytes = await downloadImage(page, "GIFをダウンロード", "arigatou.gif");
  expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
  await page.getByRole("button", { name: "ふるふる", exact: true }).click();
  await expect(page.getByRole("button", { name: "ふるふる", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("おまかせの応答待ちに手で選んだ動きは上書きされない", async ({ page }) => {
  await page.getByRole("button", { name: "動く文字", exact: true }).click();
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("ありがとう");
  const pending = new Promise<Route>(resolve => {
    void page.route("**/suggest", resolve);
  });
  await page.getByRole("button", { name: /おまかせ/ }).click();
  const route = await pending;
  const choice = page.getByRole("button", { name: "ちらっ", exact: true });
  const cancelled = page.waitForEvent("requestfailed", req => req.url().endsWith("/suggest"));
  await choice.click();
  await route.fulfill({ json: { colorIndex: 4, fontIndex: 1, motion: "bow" } });
  await cancelled;
  await expect(choice).toHaveAttribute("aria-pressed", "true");
});

async function expectSuggestionCancelledByClick(page: Page, button: Locator) {
  const pending = new Promise<Route>(resolve => {
    void page.route("**/suggest", resolve);
  });
  await page.getByRole("button", { name: "AIにおまかせ" }).click();
  const route = await pending;
  const cancelled = page.waitForEvent("requestfailed", req => req.url().endsWith("/suggest"));
  await button.click();
  await route.fulfill({ json: { colorIndex: 4, fontIndex: 1 } });
  await cancelled;
}

for (const [kind, name] of [["文字色", "赤"], ["フォント", "明朝体"], ["選択済みのフォント", "ゴシック"]]) {
  test(`おまかせの応答待ちに手で選んだ${kind}は上書きされない`, async ({ page }) => {
    await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("ありがとう");
    const choice = page.getByRole("button", { name, exact: true });
    if (kind === "選択済みのフォント") await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expectSuggestionCancelledByClick(page, choice);
    await expect(choice).toHaveAttribute("aria-pressed", "true");
  });
}

test("おまかせの応答待ちに対象のコマを削除しても同じ文字の隣のコマに提案が付かない", async ({ page }) => {
  await fillFrames(page, ["A", "B", "B"]);
  await page.getByRole("button", { name: "赤", exact: true }).click();
  await page.getByRole("textbox", { name: "2コマ目のテキスト" }).focus();
  await expectSuggestionCancelledByClick(page, page.getByRole("button", { name: "2コマ目を削除" }));
  expect(await frameTexts(page)).toEqual(["A", "B"]);
  await expect(page.getByRole("button", { name: "赤", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("おまかせの提案が届いた後に文字色やフォントを変えても理由が残る", async ({ page }) => {
  await page.route("**/suggest", route => route.fulfill({
    json: { colorIndex: 4, fontIndex: 1, reason: "やさしい緑と丸い文字" },
  }));
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("ありがとう");
  await page.getByRole("button", { name: "AIにおまかせ" }).click();
  const reason = page.getByText("やさしい緑と丸い文字");
  await expect(reason).toBeVisible();
  for (const name of ["赤", "明朝体"]) {
    const choice = page.getByRole("button", { name, exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(reason).toBeVisible();
  }
});
