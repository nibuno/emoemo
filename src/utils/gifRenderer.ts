import { loadRenderFont } from "./loadRenderFont";
import { createMotionRenderer } from "./motionRenderer";
import type { MotionEffect } from "./textMotions";
import { GIFEncoder, applyPalette, quantize } from "gifenc";
import { renderTextToCanvas } from "./textRenderer";

interface GifRenderFrame {
  text: string;
  fontFamily: string;
  textColor: string;
}

type GifRenderOptions = {
  backgroundColor: string | null;
  size: number;
  signal?: AbortSignal;
} & (
  | { motion: MotionEffect; frame: GifRenderFrame; onPoster?: (url: string) => void }
  | { motion?: never; frames: GifRenderFrame[]; frameDelay: number }
);

export async function renderAnimatedGif(options: GifRenderOptions): Promise<Blob> {
  const { size, backgroundColor } = options;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvasを初期化できませんでした");

  const frames = options.motion !== undefined ? [options.frame] : options.frames;
  const loadedFrames = await Promise.all(frames.map(async frame => ({
    ...frame, fontFamily: await loadRenderFont(frame.fontFamily, size, frame.text),
  })));

  options.signal?.throwIfAborted();

  const gif = GIFEncoder();
  const format = backgroundColor === null ? "rgba4444" : "rgb565";
  const appendFrame = (delay: number, onPoster?: (url: string) => void) => {
    const pixels = ctx.getImageData(0, 0, size, size);
    const { data } = pixels;
    if (backgroundColor === null) {
      // GIF は半透明を持てない。文字色によって輪郭の太さが変わらないよう、先に透過を決める。
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) data.fill(0, i, i + 4);
        else data[i + 3] = 255;
      }
    }
    const palette = quantize(data, 256, { format, oneBitAlpha: true });
    const index = applyPalette(data, palette, format);
    if (backgroundColor !== null) {
      // 左上は余白なので、減色後もそのパレット色に元の背景色を使う
      palette[index[0]] = [data[0], data[1], data[2]];
    }
    const transparentIndex = palette.findIndex((color) => color[3] === 0);

    gif.writeFrame(index, size, size, {
      palette,
      delay,
      repeat: 0,
      dispose: 2,
      ...(transparentIndex >= 0 && { transparent: true, transparentIndex }),
    });
    if (onPoster) {
      for (let i = 0; i < index.length; i++) {
        const color = palette[index[i]];
        data[i * 4] = color[0];
        data[i * 4 + 1] = color[1];
        data[i * 4 + 2] = color[2];
        data[i * 4 + 3] = index[i] === transparentIndex ? 0 : 255;
      }
      ctx.putImageData(pixels, 0, 0);
      onPoster(canvas.toDataURL("image/png"));
    }
  };

  if (options.motion !== undefined) {
    const renderer = createMotionRenderer(ctx, options.motion, loadedFrames[0], backgroundColor);
    for (let i = 0; i < renderer.count; i++) {
      const delay = renderer.draw(i);
      appendFrame(delay, i === 0 ? options.onPoster : undefined);
    }
  } else {
    for (const frame of loadedFrames) {
      renderTextToCanvas(ctx, {
        lines: frame.text.split("\n"), fontFamily: frame.fontFamily, textColor: frame.textColor,
        backgroundColor, canvasWidth: size, canvasHeight: size,
      });
      appendFrame(options.frameDelay);
    }
  }

  gif.finish();
  const encoded = gif.bytes();
  const bytes = new Uint8Array(encoded.byteLength);
  bytes.set(encoded);
  return new Blob([bytes.buffer], { type: "image/gif" });
}
