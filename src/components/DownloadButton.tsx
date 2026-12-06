import { useEffect, useRef, useState } from "react";
import { playCheckFeedback } from "../utils/checkFeedback";
import Button from "./Button";
import type { OutputMode } from "./ModeSwitcher";

interface DownloadButtonProps {
  mode: OutputMode;
  textColor: string;
  canDownload: boolean;
  isDownloading: boolean;
  onDownload: () => Promise<boolean>;
}

function DownloadButton({ mode, textColor, canDownload, isDownloading, onDownload }: DownloadButtonProps) {
  const [saved, setSaved] = useState(false);
  const iconRef = useRef<HTMLSpanElement>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function handleClick() {
    window.clearTimeout(timer.current);
    setSaved(false);
    const success = await onDownload();
    if (!success || !iconRef.current) return;
    setSaved(true);
    playCheckFeedback(iconRef.current, { peak: 1.35, duration: 380, distance: 30 });
    timer.current = window.setTimeout(() => setSaved(false), 1600);
  }

  const showCheck = saved && canDownload;
  let label = `${mode === "gif" ? "GIF" : "PNG"}をダウンロード`;
  if (isDownloading) label = "作成中...";
  else if (showCheck) label = "保存しました";

  return (
    <Button
      variant="primary"
      size="lg"
      fullWidth
      onClick={() => void handleClick()}
      disabled={!canDownload || isDownloading}
      style={canDownload && !isDownloading ? { backgroundColor: textColor } : undefined}
    >
      <span ref={iconRef} aria-hidden="true" className="relative size-4">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d={showCheck ? "m5 12 4.5 4.5L19 7" : "M12 15V3m0 12l-4-4m4 4l4-4M2 17l.621 2.485A2 2 0 004.561 21h14.878a2 2 0 001.94-1.515L22 17"} />
        </svg>
      </span>
      <span aria-live="polite">{label}</span>
    </Button>
  );
}

export default DownloadButton;
