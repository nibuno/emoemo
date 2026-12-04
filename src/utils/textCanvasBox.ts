/**
 * 文字を描く作業用キャンバスの大きさを決める。
 *
 * 以前は「フォントサイズ × 文字数 × 2」という当て推量の幅でキャンバスを作っていた。
 * 128px の絵文字ではフォントサイズが 192px になるので、1 行 114 文字あたりで
 * Safari のキャンバス上限（約1677万ピクセル）を超えて何も描けなくなり、
 * さらに 1 文字打つたびに 6 フォント分この大きさで全ピクセルを走査していた。
 *
 * ここでは実測した字形の範囲（ink）から必要な大きさだけを求める。
 */

/** 作業用キャンバスの 1 辺の上限 */
export const MAX_CANVAS_SIDE = 8192;

/** 作業用キャンバスの面積の上限。Safari の上限（約1677万）に余裕を持たせた値 */
export const MAX_CANVAS_AREA = 4_000_000;

/** 字形が端で欠けないための余白。フォントサイズに対する比率 */
const MARGIN_RATIO = 0.05;

/**
 * 1 行分の字形の範囲。`TextMetrics` の actualBoundingBox* と同じ意味で、
 * left は描画位置から左へ、ascent は上へはみ出す量（いずれも正の値ではみ出す）。
 */
export interface InkMetrics {
  left: number;
  right: number;
  ascent: number;
  descent: number;
}

/** 1 行分の作業用キャンバスの大きさと、字形を描き始める位置 */
export interface LineBox {
  width: number;
  height: number;
  drawX: number;
  drawY: number;
}

export interface CanvasPlan {
  /** 全行に共通で使うフォントサイズ。行ごとに変えると行の大小が崩れる */
  fontSize: number;
  boxes: LineBox[];
}

function margin(fontSize: number): number {
  return Math.ceil(fontSize * MARGIN_RATIO);
}

function boxSize(ink: InkMetrics, scale: number, m: number): LineBox {
  return {
    width: Math.ceil((ink.left + ink.right) * scale) + m * 2,
    height: Math.ceil((ink.ascent + ink.descent) * scale) + m * 2,
    drawX: Math.ceil(ink.left * scale) + m,
    drawY: Math.ceil(ink.ascent * scale) + m,
  };
}

/**
 * 実測した字形の範囲から、各行の作業用キャンバスの大きさを決める。
 *
 * どれか 1 行でも上限を超えるなら、全行で同じだけフォントサイズを縮める。
 * 行ごとに違うサイズで描くと、あとで共通の倍率で拡大したときに
 * 行の大小が崩れるため。
 *
 * @param metrics 各行の字形の範囲。字形のない行は呼び出し側で除いておく
 * @param baseFontSize 縮める前のフォントサイズ
 */
export function planLineCanvases(metrics: InkMetrics[], baseFontSize: number): CanvasPlan {
  const baseMargin = margin(baseFontSize);
  let shrink = 1;

  for (const ink of metrics) {
    const width = ink.left + ink.right + baseMargin * 2;
    const height = ink.ascent + ink.descent + baseMargin * 2;
    if (width <= 0 || height <= 0) continue;
    shrink = Math.min(
      shrink,
      MAX_CANVAS_SIDE / width,
      MAX_CANVAS_SIDE / height,
      Math.sqrt(MAX_CANVAS_AREA / (width * height)),
    );
  }

  const fontSize = shrink < 1 ? Math.max(1, Math.floor(baseFontSize * shrink)) : baseFontSize;
  const scale = fontSize / baseFontSize;
  const m = margin(fontSize);

  return { fontSize, boxes: metrics.map((ink) => boxSize(ink, scale, m)) };
}
