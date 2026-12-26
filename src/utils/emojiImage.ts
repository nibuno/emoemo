import { captureException } from "./errorReporter";
import { loadRenderFont } from "./loadRenderFont";
import { renderTextToCanvas } from "./textRenderer";
import { renderAnimatedGif } from "./gifRenderer";
import type { EmojiImageOptions } from "../types";
import type { SavedEmoji } from "../types/emoji";

/** 絵文字を描き、PNG の data URL で返す */
export async function renderEmojiDataUrl(options: EmojiImageOptions): Promise<string> {
  try {
    const canvas = await drawEmoji(options);
    return canvas.toDataURL("image/png");
  } catch (error) {
    captureException(error, "image.render");
    throw error;
  }
}

/** 保存時の失敗は呼び出し元で download.png として報告する。 */
export async function renderEmojiPngBlob(options: EmojiImageOptions): Promise<Blob> {
  const canvas = await drawEmoji(options);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("PNGを作れませんでした"));
      }
    }, "image/png");
  });
}

async function drawEmoji({
  text,
  fontFamily,
  textColor,
  backgroundColor = null,
  size,
}: EmojiImageOptions): Promise<HTMLCanvasElement> {
  const displayFont = await loadRenderFont(fontFamily, size, text);

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvasを初期化できませんでした");

  renderTextToCanvas(ctx, {
    lines: text.split("\n"),
    fontFamily: displayFont,
    textColor,
    backgroundColor,
    canvasWidth: size,
    canvasHeight: size,
  });
  return canvas;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("data URLに変換できませんでした"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("data URLに変換できませんでした"));
    reader.readAsDataURL(blob);
  });
}

export async function renderSavedEmoji(emoji: SavedEmoji, size: number): Promise<string> {
  if (emoji.kind === "image") {
    return renderEmojiDataUrl({ ...emoji.frame, size });
  }
  const animation = emoji.kind === "gif"
    ? { frames: emoji.frames, frameDelay: emoji.frameDelay }
    : { motion: emoji.kind, frame: emoji.frame };
  const blob = await renderAnimatedGif({ ...animation, backgroundColor: null, size }).catch(error => {
    captureException(error, "gif.render");
    throw error;
  });
  try {
    return await blobToDataUrl(blob);
  } catch (error) {
    captureException(error, "image.encode");
    throw error;
  }
}
