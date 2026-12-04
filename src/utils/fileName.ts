/**
 * 入力した文字から、ダウンロードするファイル名を作る。
 *
 * - 改行はファイル名に使えないので `_` にする（GIF の複数行入力で起きる）
 * - Windows と macOS で使えない文字も `_` にする
 * - 長すぎる名前を避けるため 60 文字で切る
 * - 空になったら `emoji` にする（空白だけを入力した場合など）
 */
export function safeFileName(text: string, extension: "png" | "gif"): string {
  const base = text
    .trim()
    .replace(/\n/g, "_")
    .replace(/[\\/:*?"<>|]/g, "_")
    .slice(0, 60) || "emoji";
  return `${base}.${extension}`;
}
