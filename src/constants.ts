import type { BackgroundMode } from "./types";

export const CANVAS_SIZE = 128;

/** GIF の最大コマ数。editorReducer の追加判定と GifFrames.tsx の表示で共有する */
export const MAX_GIF_FRAMES = 6;

export const TEMPO_OPTIONS = [
  { label: "はやい", delay: 450 },
  { label: "ふつう", delay: 1000 },
  { label: "ゆっくり", delay: 1500 },
] as const;

export const BACKGROUND_COLORS = {
  white: "#ffffff",
  dark: "#1A1D21",
  transparent: null,
} satisfies Record<BackgroundMode, string | null>;

export function isBackgroundMode(value: unknown): value is BackgroundMode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BACKGROUND_COLORS, value);
}

// 絵文字は Slack のライト(#ffffff)とダーク(#1A1D21)の両方に載るので、
// どちらに対してもコントラスト比 3:1（図形・大きな文字の基準）以上を満たす色を選ぶ。
// 黒だけは例外。ダークでは 1.24 で沈むが、いちばん使う色なので残している。
// 並び順はおまかせAPI（emoemo-proxy）が colorIndex で参照するため変えない。
export const COLOR_OPTIONS = [
  { value: '#000000', label: '黒' },      // 白 21.00 / 暗  1.24
  { value: '#EF4444', label: '赤' },      // 白  3.76 / 暗  4.49
  { value: '#D97706', label: '山吹' },    // 白  3.19 / 暗  5.31
  { value: '#59A014', label: '黄緑' },    // 白  3.25 / 暗  5.21
  { value: '#0E9F6E', label: '緑' },      // 白  3.39 / 暗  5.00
  { value: '#0891B2', label: '水色' },    // 白  3.68 / 暗  4.59
  { value: '#3573E6', label: '青' },      // 白  3.82 / 暗  3.82
  { value: '#A05AF0', label: '紫' },      // 白  4.03 / 暗  4.20
  { value: '#E8468F', label: 'ピンク' },  // 白  3.68 / 暗  4.59
  { value: '#EA580C', label: 'オレンジ' },// 白  3.56 / 暗  4.75
] as const;

export const FONTS = [
  { value: "'Noto Sans JP'",       label: "ゴシック" },
  { value: "'M PLUS Rounded 1c'",  label: "丸ゴシック" },
  { value: "'Noto Serif JP'",      label: "明朝体" },
  { value: "'Zen Kaku Gothic New'",label: "モダン" },
  { value: "'Mochiy Pop One'",     label: "ポップ" },
  { value: "'Hachi Maru Pop'",     label: "手書き" },
] as const;
