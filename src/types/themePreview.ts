import type { MotionEffect } from "../utils/textMotions";
import type { GifFrame } from "./gif";

export interface ThemePreviewProps {
  frames: GifFrame[];
  currentIndex: number;
  motionSrc?: string;
  motion?: MotionEffect;
  backgroundColor: string | null;
}

/** 各コマを描いた画像。描画に失敗したコマや未入力のコマは null */
export interface ThemePreviewImages {
  frames: GifFrame[];
  backgroundColor: string | null;
  srcs: Array<string | null>;
}
