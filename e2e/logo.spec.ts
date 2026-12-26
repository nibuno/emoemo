import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // 本番への送信と外部フォントの読み込みを止める。
  await page.route("https://**/*", route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
  });
  await page.goto("./");
});

function logo(page: Page) {
  return page.getByRole("button", { name: "emoemo", exact: true });
}

// ロゴが動いている間も、位置が安定するのを待たずに押す。
async function clickLogo(page: Page, count: number) {
  await logo(page).evaluate((button: HTMLButtonElement, times) => {
    for (let i = 0; i < times; i++) button.click();
  }, count);
}

// 雨と同じサイズ・透明背景で描かれる Slack プレビューと画像を照合する。
async function previewImage(page: Page, text: string) {
  await page.getByRole("button", { name: "透明", exact: true }).click();
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill(text);
  return page.getByAltText(text, { exact: true }).first().evaluate((img: HTMLImageElement) => img.src);
}

test("ロゴを5連打すると編集中の絵文字が40個降り、落ち終わると消える", async ({ page }) => {
  const current = await previewImage(page, "NOW");
  const drops = page.locator("img.emoji-drop");

  await clickLogo(page, 5);

  await expect(drops).toHaveCount(40);
  await expect(drops.first()).toHaveAttribute("src", current);
  await drops.first().evaluate(image => image.getAnimations()[0].finish());
  await expect(drops).toHaveCount(39);
  await drops.evaluateAll(images => {
    for (const image of images) {
      for (const animation of image.getAnimations()) animation.finish();
    }
  });
  await expect(drops).toHaveCount(0);
});

test("入力も履歴もないときは見本の絵文字が降る", async ({ page }) => {
  // 先頭のフォントと色（既定のゴシック・黒）を選ぶ。
  await page.evaluate(() => { Math.random = () => 0; });

  await clickLogo(page, 5);

  const drop = await page.locator("img.emoji-drop").first().getAttribute("src");
  expect(drop).toBe(await previewImage(page, "emo\nemo"));
});

test("編集中の絵文字に加えて、ダウンロード履歴の絵文字も降る", async ({ page }) => {
  const saved = await previewImage(page, "OLD");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PNGをダウンロード" }).click();
  await download;
  await page.getByRole("textbox", { name: "テキスト", exact: true }).fill("NEW");
  // 候補の末尾（履歴は1件）を必ず選ぶ。
  await page.evaluate(() => { Math.random = () => 0.99; });

  await clickLogo(page, 5);

  await expect(page.locator("img.emoji-drop").first()).toHaveAttribute("src", saved);
});

test("間を空けても通算10回目だけはロゴが画面外へ飛んで戻る", async ({ page }) => {
  await page.clock.install();
  await page.evaluate(() => { Math.random = () => 0; }); // 真右に飛ばす
  await clickLogo(page, 4);
  await page.clock.fastForward(500);
  await clickLogo(page, 4);
  await page.clock.fastForward(500);

  const result = await logo(page).evaluate((button: HTMLButtonElement) => {
    button.click(); // 9回目
    const previous = button.getAnimations();
    const usualDuration = previous.at(-1)?.effect?.getTiming().duration;
    for (const animation of previous) animation.cancel();
    const start = button.getBoundingClientRect().left;

    button.click();
    const animations = button.getAnimations();
    const escape = animations[0];
    escape.pause();
    escape.currentTime = 750;
    const outside = button.getBoundingClientRect().left >= window.innerWidth;
    const opacity = getComputedStyle(button).opacity;
    escape.finish();
    return {
      usualDuration, count: animations.length, duration: escape.effect?.getTiming().duration,
      outside, opacity, returned: button.getBoundingClientRect().left === start,
    };
  });

  expect(result).toEqual({
    usualDuration: 250, count: 1, duration: 1500, outside: true, opacity: "0", returned: true,
  });
});

// 雨の描画は非同期なので、クリック直後ではなくロゴの演出が終わってから確かめる。
async function expectNoRain(page: Page) {
  await logo(page).evaluate(async button => {
    await Promise.all(button.getAnimations().map(animation => animation.finished));
  });
  await expect(page.locator("img.emoji-drop")).toHaveCount(0);
}

test("動きを減らす設定では5連打しても雨が降らない", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });

  await clickLogo(page, 5);

  await expectNoRain(page);
});

test("4連打のあと400ms以上空けて押しても雨が降らない", async ({ page }) => {
  await page.clock.install();

  await clickLogo(page, 4);
  await page.clock.fastForward(400);
  await clickLogo(page, 1);

  await expectNoRain(page);
});
