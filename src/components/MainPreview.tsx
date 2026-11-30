import { useEffect, useRef } from "react";
import { renderTextToCanvas } from "../utils/textRenderer";

interface PreviewFrame {
  text: string;
  fontFamily: string;
  textColor: string;
}

interface MainPreviewProps {
  frame: PreviewFrame;
  backgroundColor: string | null;
}

const PREVIEW_SIZE = 192;
const PLACEHOLDER_COLOR = "#9ca3af";

/** いま作っているものを大きく見せる。画像でもGIFでも、ここが完成形 */
function MainPreview({ frame, backgroundColor }: MainPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = PREVIEW_SIZE * dpr;
    canvas.height = PREVIEW_SIZE * dpr;
    ctx.scale(dpr, dpr);

    const isEmpty = !frame.text.trim();
    renderTextToCanvas(ctx, {
      lines: (isEmpty ? "未入力" : frame.text).split("\n"),
      fontFamily: frame.fontFamily,
      textColor: isEmpty ? PLACEHOLDER_COLOR : frame.textColor,
      backgroundColor,
      canvasWidth: PREVIEW_SIZE,
      canvasHeight: PREVIEW_SIZE,
    });
  }, [backgroundColor, frame]);

  return (
    <canvas
      ref={canvasRef}
      data-transparent={backgroundColor === null}
      className="mx-auto rounded-xl border border-gray-200"
      style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
      aria-label="プレビュー"
    />
  );
}

export default MainPreview;
