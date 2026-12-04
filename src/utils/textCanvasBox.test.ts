import { describe, expect, it } from "vitest";
import {
  MAX_CANVAS_AREA,
  MAX_CANVAS_SIDE,
  planLineCanvases,
  type InkMetrics,
} from "./textCanvasBox";

/** 128px の絵文字を描くときのフォントサイズ（canvasWidth * 1.5） */
const FONT_SIZE = 192;

/** 「あ」1 文字くらいの字形 */
const oneChar: InkMetrics = { left: 0, right: 192, ascent: 140, descent: 40 };

function area(box: { width: number; height: number }): number {
  return box.width * box.height;
}

describe("planLineCanvases", () => {
  it("上限に収まるならフォントサイズを変えない", () => {
    const plan = planLineCanvases([oneChar], FONT_SIZE);
    expect(plan.fontSize).toBe(FONT_SIZE);
  });

  it("字形の範囲に余白を足した大きさにする", () => {
    const { boxes } = planLineCanvases([oneChar], FONT_SIZE);
    // 余白はフォントサイズの 5%（192 * 0.05 を切り上げて 10）
    expect(boxes[0]).toEqual({
      width: 192 + 10 * 2,
      height: 180 + 10 * 2,
      drawX: 0 + 10,
      drawY: 140 + 10,
    });
  });

  it("左へはみ出す字形の分だけ描き始めをずらす", () => {
    // 斜体や手書き系のフォントは left が正になる
    const italic: InkMetrics = { left: 30, right: 200, ascent: 150, descent: 50 };
    const { boxes } = planLineCanvases([italic], FONT_SIZE);
    expect(boxes[0]?.drawX).toBe(30 + 10);
    expect(boxes[0]?.width).toBe(30 + 200 + 10 * 2);
  });

  it("空の配列を渡しても落ちない", () => {
    const plan = planLineCanvases([], FONT_SIZE);
    expect(plan.fontSize).toBe(FONT_SIZE);
    expect(plan.boxes).toEqual([]);
  });

  describe("上限を超えるとき", () => {
    it("1 辺が上限を超えたらフォントサイズを縮める", () => {
      const wide: InkMetrics = { left: 0, right: 10_000, ascent: 140, descent: 40 };
      const plan = planLineCanvases([wide], FONT_SIZE);
      expect(plan.fontSize).toBeLessThan(FONT_SIZE);
      expect(plan.boxes[0]?.width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    });

    it("面積が上限を超えたらフォントサイズを縮める", () => {
      const big: InkMetrics = { left: 0, right: 8_000, ascent: 700, descent: 300 };
      const plan = planLineCanvases([big], FONT_SIZE);
      expect(plan.fontSize).toBeLessThan(FONT_SIZE);
      const box = plan.boxes[0];
      expect(box).toBeDefined();
      expect(area(box)).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    });

    it("1 行 114 文字でも上限に収まる（Safari が描けなくなっていた長さ）", () => {
      // 以前は「フォントサイズ × 文字数 × 2」の幅で作っていたため、
      // 192 * 114 * 2 × 192 * 2 = 約1680万ピクセルで Safari の上限を超えていた
      const long: InkMetrics = { left: 0, right: 192 * 114, ascent: 140, descent: 40 };
      const plan = planLineCanvases([long], FONT_SIZE);
      const box = plan.boxes[0];
      expect(box).toBeDefined();
      expect(box.width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
      expect(box.height).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
      expect(area(box)).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    });

    it("極端に長くてもフォントサイズは 1 を下回らない", () => {
      const absurd: InkMetrics = { left: 0, right: 192 * 100_000, ascent: 140, descent: 40 };
      const plan = planLineCanvases([absurd], FONT_SIZE);
      expect(plan.fontSize).toBeGreaterThanOrEqual(1);
    });
  });

  describe("複数行", () => {
    const short: InkMetrics = { left: 0, right: 192, ascent: 160, descent: 40 };
    const tall: InkMetrics = { left: 0, right: 192, ascent: 80, descent: 20 };

    it("行の高さの比を保つ", () => {
      const { boxes } = planLineCanvases([short, tall], FONT_SIZE);
      const margin = 10 * 2;
      // 200 : 100 の比がそのまま残る
      expect((boxes[0].height - margin) / (boxes[1].height - margin)).toBeCloseTo(2, 5);
    });

    it("1 行だけ上限を超えても、全行で同じフォントサイズを使う", () => {
      // 行ごとに違うサイズで描くと、共通の倍率で拡大したときに行の大小が崩れる。
      // 計画が返すフォントサイズは 1 つだけなので、全行が同じ縮尺になる。
      const wide: InkMetrics = { left: 0, right: 30_000, ascent: 140, descent: 40 };
      const plan = planLineCanvases([short, wide], FONT_SIZE);
      expect(plan.fontSize).toBeLessThan(FONT_SIZE);

      // 短い行も縮んだフォントサイズで計画される
      const scale = plan.fontSize / FONT_SIZE;
      const margin = Math.ceil(plan.fontSize * 0.05) * 2;
      expect(plan.boxes[0].width - margin).toBe(Math.ceil(192 * scale));
      expect(plan.boxes[1].width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    });

    it("どの行も上限に収まる", () => {
      const lines = [short, tall, { left: 0, right: 192 * 60, ascent: 140, descent: 40 }];
      const { boxes } = planLineCanvases(lines, FONT_SIZE);
      for (const box of boxes) {
        expect(box.width).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
        expect(box.height).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
        expect(area(box)).toBeLessThanOrEqual(MAX_CANVAS_AREA);
      }
    });
  });
});
