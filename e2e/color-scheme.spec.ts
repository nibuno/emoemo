import { expect, test, type BrowserContext, type Page } from "@playwright/test";

async function recordViewTransitions(context: BrowserContext) {
  await context.addInitScript(() => {
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = (...args) => {
      performance.mark("view-transition-start");
      const transition = start(...args);
      void transition.ready.then(() => {
        const timing = ["old", "new"].map((state) => {
          const style = getComputedStyle(document.documentElement, `::view-transition-${state}(root)`);
          return [style.animationDuration, style.animationTimingFunction];
        });
        performance.mark("view-transition-timing", { detail: timing });
      }, () => {});
      return transition;
    };
  });
}

function transitionCount(page: Page) {
  return page.evaluate(() => performance.getEntriesByName("view-transition-start").length);
}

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
  await recordViewTransitions(context);
  const app = await context.newPage();
  const privacy = await context.newPage();
  await app.emulateMedia({ colorScheme: "light" });
  await privacy.emulateMedia({ colorScheme: "light" });
  await app.goto("./");
  await privacy.goto("./privacy.html");

  await privacy.getByRole("button", { name: "ダークモード" }).click();
  await expect(app.locator("html")).toHaveClass(/\bdark\b/);
  await expect(app.getByRole("button", { name: "ダークモード" })).toHaveAttribute("aria-pressed", "true");
  expect(await transitionCount(app)).toBe(0);
});

test("OS の変更は即時反映し、手で押したときだけ新旧の画面を400msでクロスフェードする", async ({ context, page }) => {
  await recordViewTransitions(context);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("./");
  const button = page.getByRole("button", { name: "ダークモード" });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await transitionCount(page)).toBe(0);

  const box = await button.boundingBox();
  if (!box) throw new Error("配色切り替えボタンの位置を取得できません");
  // 上端から1pxの位置で押し、縮みきってから離す。
  await page.mouse.move(box.x + box.width / 2, box.y + 1);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.up();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => page.evaluate(() => {
    const [entry] = performance.getEntriesByName("view-transition-timing") as PerformanceMark[];
    return entry?.detail as unknown;
  })).toEqual([["0.4s", "ease-out"], ["0.4s", "ease-out"]]);
});

test("動きを減らす設定では手で配色を切り替えても演出が始まらない", async ({ context, page }) => {
  await recordViewTransitions(context);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("./");
  const button = page.getByRole("button", { name: "ダークモード" });
  await button.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await transitionCount(page)).toBe(0);
  expect(await button.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test("View Transitions に未対応でも手で配色を切り替えられる", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, "startViewTransition", { value: undefined }));
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("./");
  const button = page.getByRole("button", { name: "ダークモード" });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});
