import type { MotionEffect } from "../utils/textMotions";
import { useEffect, useMemo, useState } from "react";
import { CANVAS_SIZE } from "../constants";
import type { SavedEmojiFrame } from "../types/emojiRain";
import { renderAnimatedGif } from "../utils/gifRenderer";

interface PreviewRequest {
  motion: MotionEffect;
  frame: SavedEmojiFrame;
  backgroundColor: string | null;
}

interface MotionPreview {
  request: PreviewRequest;
  url: string;
  poster: string;
  blob: Blob;
}

/** Slack の本文とリアクションには保存時と同じ GIF を使う。 */
export function useMotionPreview(motion: MotionEffect | null, frame: SavedEmojiFrame, backgroundColor: string | null) {
  // 同じ選択へ戻った場合も、前回解放した URL を再表示しない。
  const request = useMemo(() => motion ? { motion, frame, backgroundColor } : null, [motion, frame, backgroundColor]);
  const [preview, setPreview] = useState<MotionPreview | null>(null);
  useEffect(() => {
    if (!request?.frame.text.trim()) return;
    const controller = new AbortController();
    let url: string | undefined;
    // 入力中は静止画で応答し、入力が落ち着いたところで GIF を生成する。
    const timer = window.setTimeout(async () => {
      try {
        let poster = "";
        const blob = await renderAnimatedGif({
          ...request, size: CANVAS_SIZE, signal: controller.signal,
          onPoster: (url: string) => { poster = url; },
        });
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setPreview({ request, url, poster, blob });
      } catch {
        // 静止画を表示したままにする。保存ボタンで再生成できる。
      }
    }, 120);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [request]);
  return preview?.request === request ? preview : null;
}
