import { usePreviewCanvas } from "../hooks/usePreviewCanvas";
import type { SavedEmojiFrame } from "../types/emojiRain";
import type { MotionEffect } from "../utils/textMotions";

interface MainPreviewProps {
  frame: SavedEmojiFrame;
  motion?: MotionEffect;
  playing?: boolean;
  label?: string;
  backgroundColor: string | null;
}

const PREVIEW_SIZE = 192;
const PLACEHOLDER_COLOR = "#9ca3af";

/** いま作っているものを大きく見せる。画像でもGIFでも、ここが完成形 */
function MainPreview({ frame, backgroundColor, motion, playing, label }: MainPreviewProps) {
  const isEmpty = !frame.text.trim();
  const canvasRef = usePreviewCanvas({
    text: isEmpty ? "未入力" : frame.text,
    fontFamily: frame.fontFamily,
    textColor: isEmpty ? PLACEHOLDER_COLOR : frame.textColor,
    backgroundColor,
    size: PREVIEW_SIZE,
    motion,
    playing,
  });

  return (
    <canvas
      ref={canvasRef}
      role="img"
      data-transparent={backgroundColor === null}
      className="mx-auto rounded-xl border border-gray-200 dark:border-gray-700"
      style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
      aria-label={label ?? (isEmpty ? "完成プレビュー（未入力）" : "完成プレビュー")}
    />
  );
}

export default MainPreview;
