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
  ["Chrome", /\b(?:Chrome|CriOS)\/(\d{1,3})/],
  ["Safari", /\bVersion\/(\d{1,3})\S* (?:Mobile\/\S+ )?Safari\//],
];

// Windows と macOS は User-Agent のバージョンが固定されていて実際と合わないため、名前だけにする。
const osRules: readonly Rule[] = [
  ["iOS", /\b(?:iPhone|iPad|iPod)\b.*? OS (\d{1,3})_/],
  ["Android", /\bAndroid (\d{1,3})/],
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
