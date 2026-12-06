import type { SavedEmojiFrame } from "../types/emojiRain";
import { layoutMotion, type MotionEffect } from "./textMotions";
import { renderTextToCanvas } from "./textRenderer";

/** 指定の解像度で一度だけ文字を描き、その字形を各コマで変形する。 */
export function createMotionRenderer(
  ctx: CanvasRenderingContext2D,
  motion: MotionEffect,
  frame: SavedEmojiFrame,
  background: string | null,
) {
  const size = ctx.canvas.width;
  const lettering = document.createElement("canvas");
  lettering.width = lettering.height = size;
  const ink = lettering.getContext("2d");
  if (!ink) throw new Error("Canvasを初期化できませんでした");
  renderTextToCanvas(ink, {
    lines: frame.text.split("\n"), fontFamily: frame.fontFamily, textColor: frame.textColor,
    backgroundColor: null, canvasWidth: size, canvasHeight: size,
  });

  const poses = layoutMotion(motion);
  return {
    count: poses.length,
    draw(index: number) {
      const pose = poses[index];
      if (background === null) {
        ctx.clearRect(0, 0, size, size);
      } else {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, size, size);
      }
      const width = size * pose.width;
      const height = size * pose.height;
      ctx.save();
      ctx.translate(size * pose.x, size * pose.y);
      ctx.rotate(pose.rotation);
      ctx.drawImage(lettering, -width / 2, -height / 2, width, height);
      ctx.restore();
      return pose.delay;
    },
  };
}
