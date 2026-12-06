import { useEffect, useRef } from "react";
import { loadRenderFont } from "../utils/loadRenderFont";
import { renderTextToCanvas } from "../utils/textRenderer";
import { createMotionRenderer } from "../utils/motionRenderer";
import type { MotionEffect } from "../utils/textMotions";

interface PreviewOptions {
  text: string;
  fontFamily: string;
  textColor: string;
  backgroundColor: string | null;
  size: number;
  motion?: MotionEffect;
  playing?: boolean;
}

export function usePreviewCanvas({ text, fontFamily, textColor, backgroundColor, size, motion, playing }: PreviewOptions) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let current = true;
    let timer: number | undefined;
    let displayFont = fontFamily;

    function draw() {
      const canvas = canvasRef.current;
      if (!current || !canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      window.clearTimeout(timer);
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.height = Math.round(size * dpr);
      if (motion) {
        const renderer = createMotionRenderer(ctx, motion, { text, fontFamily: displayFont, textColor }, backgroundColor);
        function paint(index: number) {
          const delay = renderer.draw(index);
          if (playing) timer = window.setTimeout(() => paint((index + 1) % renderer.count), delay);
        }
        paint(0);
        return;
      }
      renderTextToCanvas(ctx, {
        lines: text.split("\n"),
        fontFamily: displayFont,
        textColor,
        backgroundColor,
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
      });
    }

    // 日本語フォントは文字ごとに配信ファイルが異なるので、表示する全文を渡す。
    const font = `700 ${size}px ${fontFamily}`;
    if (!document.fonts.check(font, text)) {
      displayFont = `${fontFamily}, sans-serif`;
      void loadRenderFont(fontFamily, size, text).then(loadedFont => {
        if (loadedFont === displayFont) return;
        displayFont = loadedFont;
        draw();
      });
    }
    draw();

    // ズームやモニターの移動後も画面の解像度に合わせる。
    function watchResolution() {
      const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      query.addEventListener("change", onResolutionChange, { once: true });
      return query;
    }
    let resolution = watchResolution();
    function onResolutionChange() {
      draw();
      resolution = watchResolution();
    }
    return () => {
      current = false;
      window.clearTimeout(timer);
      resolution.removeEventListener("change", onResolutionChange);
    };
  }, [text, fontFamily, textColor, backgroundColor, size, motion, playing]);

  return canvasRef;
}
