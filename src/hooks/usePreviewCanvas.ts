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

    function draw(displayFont: string) {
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
        fontFamily: displayFont,
        textColor,
        backgroundColor,
        canvasWidth: size,
        canvasHeight: size,
      });
    }

    // 日本語フォントは文字ごとに配信ファイルが異なるので、表示する全文を渡す。
    const font = `700 ${size}px ${fontFamily}`;
    if (document.fonts.check(font, text)) {
      draw(fontFamily);
    } else {
      // 待機中は最新の入力を端末の書体で揃え、取得に失敗した場合も表示を保つ。
      draw("sans-serif");
      document.fonts.load(font, text).then(() => draw(fontFamily), () => {});
    }
    return () => { current = false; };
  }, [text, fontFamily, textColor, backgroundColor, size]);

  return canvasRef;
}
