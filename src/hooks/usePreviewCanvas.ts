import { useEffect, useRef } from "react";
import { renderTextToCanvas } from "../utils/textRenderer";

interface PreviewOptions {
  text: string;
  fontFamily: string;
  textColor: string;
  backgroundColor: string | null;
  size: number;
}

export function usePreviewCanvas({ text, fontFamily, textColor, backgroundColor, size }: PreviewOptions) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let current = true;

    function draw() {
      const canvas = canvasRef.current;
      if (!current || !canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      ctx.scale(dpr, dpr);
      renderTextToCanvas(ctx, {
        lines: text.split("\n"),
        fontFamily,
        textColor,
        backgroundColor,
        canvasWidth: size,
        canvasHeight: size,
      });
    }

    // 日本語フォントは文字ごとに配信ファイルが異なるので、表示する全文を渡す。
    // 配信に失敗した場合も、端末のフォントで入力内容を表示する。
    document.fonts.load(`700 ${size}px ${fontFamily}`, text).then(draw, draw);
    return () => { current = false; };
  }, [text, fontFamily, textColor, backgroundColor, size]);

  return canvasRef;
}
