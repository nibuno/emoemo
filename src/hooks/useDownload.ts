import { useCallback, useState } from "react";
import { BACKGROUND_COLORS, CANVAS_SIZE, COLOR_OPTIONS } from "../constants";
import type { NewEmoji } from "../types/emoji";
import { trackEvent } from "../utils/analytics";
import { downloadBlob } from "../utils/downloadBlob";
import { addEmojiToHistory } from "../utils/emojiHistory";
import { renderEmojiPngBlob } from "../utils/emojiImage";
import { captureException } from "../utils/errorReporter";
import { renderAnimatedGif } from "../utils/gifRenderer";

interface DownloadOptions {
  emoji: NewEmoji | null;
  fileName: string;
  selectedFontIndex: number;
  motionPreviewBlob?: Blob;
}

export function useDownload({ emoji, fileName, selectedFontIndex, motionPreviewBlob }: DownloadOptions) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownload = useCallback(async (): Promise<boolean> => {
    if (!emoji || isDownloading) return false;
    setIsDownloading(true);
    setDownloadError(null);

    try {
      const backgroundColor = BACKGROUND_COLORS[emoji.background];
      let blob: Blob;
      if (emoji.kind === "image") {
        blob = await renderEmojiPngBlob({ ...emoji.frame, backgroundColor, size: CANVAS_SIZE });
      } else if (emoji.kind === "gif") {
        blob = await renderAnimatedGif({
          frames: emoji.frames, frameDelay: emoji.frameDelay, backgroundColor, size: CANVAS_SIZE,
        });
      } else {
        // useMotionPreview は現在の編集内容に一致するプレビューだけを返す。
        blob = motionPreviewBlob ?? await renderAnimatedGif({
          motion: emoji.kind, frame: emoji.frame, backgroundColor, size: CANVAS_SIZE,
        });
      }

      downloadBlob(blob, fileName);
      trackDownload(emoji, selectedFontIndex);
      addEmojiToHistory(emoji);
      return true;
    } catch (error) {
      captureException(error, emoji.kind === "image" ? "download.png" : "download.gif");
      setDownloadError("ダウンロードできませんでした。もう一度試してね");
      console.error(error);
      return false;
    } finally {
      setIsDownloading(false);
    }
  }, [emoji, fileName, selectedFontIndex, motionPreviewBlob, isDownloading]);

  return { handleDownload, isDownloading, downloadError };
}

function trackDownload(emoji: NewEmoji, selectedFontIndex: number): void {
  const { background } = emoji;
  if (emoji.kind === "image") {
    trackEvent("download_png", {
      background,
      color_index: COLOR_OPTIONS.findIndex((color) => color.value === emoji.frame.textColor),
      font_index: selectedFontIndex,
    });
  } else if (emoji.kind === "gif") {
    trackEvent("download_gif", {
      background,
      frame_count: emoji.frames.length,
      frame_delay: emoji.frameDelay,
    });
  } else {
    trackEvent("download_motion_gif", { background, motion: emoji.kind });
  }
}
