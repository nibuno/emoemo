// interface だと Sentry の Context（任意のキーを持つオブジェクト）に代入できないので type にする。
type NameAndVersion = {
  name: string;
  version?: string;
};

type BrowserInfo = {
  browser?: NameAndVersion;
  os?: NameAndVersion;
};

type Rule = readonly [name: string, pattern: RegExp];

// Edge や Opera の User-Agent には Chrome と Safari の名前も入るので、固有の名前から順に見る。
const browserRules: readonly Rule[] = [
  ["Edge", /\bEdg(?:e|A|iOS)?\/(\d{1,3})/],
  ["Opera", /\bOPR\/(\d{1,3})/],
  ["Samsung Internet", /\bSamsungBrowser\/(\d{1,3})/],
  ["Firefox", /\b(?:Firefox|FxiOS)\/(\d{1,3})/],
  ["Headless Chrome", /\bHeadlessChrome\/(\d{1,3})/],
  // アプリ内ブラウザ。Chrome とは別に起きる不具合があるので分ける。
  ["Android WebView", /; wv\).* Chrome\/(\d{1,3})/],
  ["Chrome", /\b(?:Chrome|CriOS)\/(\d{1,3})/],
  ["Safari", /\bVersion\/(\d{1,3})\S* (?:Mobile\/\S+ )?Safari\//],
];

// User-Agent の OS のバージョンには、実際と関係なく固定された値がある。
// 誤った手がかりになるので、固定値かもしれないものは名前だけにする。
// - Windows と macOS は常に固定
// - Android は、新しい Chrome では機種名が K になり、バージョンは 10 に固定
// - iOS は、26 以降の Safari だけ 18 に固定。Safari 自身のバージョンと食い違うので見分けられる
const osRules: readonly Rule[] = [
  ["iOS", /\b(?:iPhone|iPad|iPod)\b.*? OS (?!18_.* Version\/(?!18\b))(\d{1,3})_/],
  ["iOS", /\b(?:iPhone|iPad|iPod)\b/],
  ["Android", /\bAndroid (?!10; K\b)(\d{1,3})/],
  ["Android", /\bAndroid\b/],
  ["Windows", /\bWindows NT\b/],
  ["macOS", /\bMac OS X\b/],
  ["ChromeOS", /\bCrOS\b/],
  ["Linux", /\bLinux\b/],
];

function firstMatch(rules: readonly Rule[], userAgent: string): NameAndVersion | undefined {
  for (const [name, pattern] of rules) {
    const match = pattern.exec(userAgent);
    if (match) return match[1] ? { name, version: match[1] } : { name };
  }
  return undefined;
}

/**
 * User-Agent から、ブラウザと OS の名前とメジャーバージョンだけを取り出す。
 * 端末の機種などが入り得るので、User-Agent の文字列そのものは返さない。
 */
export function describeBrowser(userAgent: string): BrowserInfo {
  return { browser: firstMatch(browserRules, userAgent), os: firstMatch(osRules, userAgent) };
}
