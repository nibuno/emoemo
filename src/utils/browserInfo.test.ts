import { describe, expect, it } from "vitest";
import { describeBrowser } from "./browserInfo";

const chromeLike = "AppleWebKit/537.36 (KHTML, like Gecko)";
const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";

describe("describeBrowser", () => {
  it.each([
    ["Windows の Chrome", `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chromeLike} Chrome/91.0.4472.124 Safari/537.36`,
      { name: "Chrome", version: "91" }, { name: "Windows" }],
    ["Edge を Chrome と取り違えない", `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chromeLike} Chrome/125.0.0.0 Safari/537.36 Edg/125.0.0.0`,
      { name: "Edge", version: "125" }, { name: "Windows" }],
    ["自動操作の Chrome", `Mozilla/5.0 (X11; Linux x86_64) ${chromeLike} HeadlessChrome/90.0.4430.0 Safari/537.36`,
      { name: "Headless Chrome", version: "90" }, { name: "Linux" }],
    ["Mac の Safari", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.3 Safari/605.1.15",
      { name: "Safari", version: "15" }, { name: "macOS" }],
    ["iPhone の Safari", `${iPhone} Version/15.3 Mobile/15E148 Safari/604.1`,
      { name: "Safari", version: "15" }, { name: "iOS", version: "15" }],
    // iPhone の Chrome は中身が Safari なので、iOS のバージョンも要る
    ["iPhone の Chrome", `${iPhone} CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1`,
      { name: "Chrome", version: "120" }, { name: "iOS", version: "15" }],
    // Safari 26 以降は OS が 18 に固定される
    ["iOS 26 の Safari", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
      { name: "Safari", version: "26" }, { name: "iOS" }],
    ["iOS 18 の Safari", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
      { name: "Safari", version: "18" }, { name: "iOS", version: "18" }],
    // 固定されるのは Safari だけで、ほかのブラウザは実際のバージョンを名乗る
    ["iOS 18 の Chrome", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1",
      { name: "Chrome", version: "143" }, { name: "iOS", version: "18" }],
    ["OS が固定された Android の Chrome", `Mozilla/5.0 (Linux; Android 10; K) ${chromeLike} Chrome/143.0.0.0 Mobile Safari/537.36`,
      { name: "Chrome", version: "143" }, { name: "Android" }],
    ["本物の Android 10", `Mozilla/5.0 (Linux; Android 10; Pixel 3) ${chromeLike} Chrome/90.0.4430.91 Mobile Safari/537.36`,
      { name: "Chrome", version: "90" }, { name: "Android", version: "10" }],
    ["Android のアプリ内ブラウザ", `Mozilla/5.0 (Linux; Android 10; K; wv) ${chromeLike} Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36`,
      { name: "Android WebView", version: "125" }, { name: "Android" }],
    ["Android の Firefox", "Mozilla/5.0 (Android 11; Mobile; rv:91.0) Gecko/91.0 Firefox/91.0",
      { name: "Firefox", version: "91" }, { name: "Android", version: "11" }],
  ])("%s", (_, userAgent, browser, os) => {
    expect(describeBrowser(userAgent)).toEqual({ browser, os });
  });

  it("端末の機種を含めない", () => {
    const info = describeBrowser(`Mozilla/5.0 (Linux; Android 11; SM-G991B) ${chromeLike} Chrome/92.0.4515.159 Mobile Safari/537.36`);
    expect(info).toEqual({ browser: { name: "Chrome", version: "92" }, os: { name: "Android", version: "11" } });
  });

  it("知らない User-Agent は何も返さない", () => {
    expect(describeBrowser("入力した文字")).toEqual({ browser: undefined, os: undefined });
  });
});
