import { usePreviewCanvas } from "../hooks/usePreviewCanvas";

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
  const isEmpty = !frame.text.trim();
  const canvasRef = usePreviewCanvas({
    text: isEmpty ? "未入力" : frame.text,
    fontFamily: frame.fontFamily,
    textColor: isEmpty ? PLACEHOLDER_COLOR : frame.textColor,
    backgroundColor,
    size: PREVIEW_SIZE,
  });

  return (
    <canvas
      ref={canvasRef}
      data-transparent={backgroundColor === null}
      className="mx-auto rounded-xl border border-gray-200 dark:border-gray-700"
      style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
      aria-label={isEmpty ? "完成プレビュー（未入力）" : "完成プレビュー"}
    />
  );
}

export default MainPreview;
