import type { ColorScheme } from "../types";

// index.html と privacy.html の先頭のスクリプトも同じキーを読む。変えるときは3か所そろえる
const STORAGE_KEY = "emoemo:color-scheme";

export function isColorScheme(value: unknown): value is ColorScheme {
  return value === "light" || value === "dark";
}

/** 手で選んだ配色。まだ選んでいなければ null で、OS の設定に従う */
export function loadColorScheme(): ColorScheme | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isColorScheme(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function saveColorScheme(scheme: ColorScheme): void {
  try {
    localStorage.setItem(STORAGE_KEY, scheme);
  } catch {
    // 保存できない環境では、開いているあいだだけ選んだ配色を使う
  }
}
