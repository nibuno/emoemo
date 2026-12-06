import type { MotionEffect } from "../utils/textMotions";
import type { BackgroundMode } from "./index";

export interface EmojiDrop {
  id: number;
  /** emoemoで描いた絵文字画像（data URL） */
  src: string;
  /** 画面幅に対する横位置（%） */
  left: number;
  size: number;
  duration: number;
  delay: number;
  /** 落ちる間の横ずれ（px） */
  drift: number;
  /** 落ちる間の回転量（deg） */
  spin: number;
}

export interface SavedEmojiFrame {
  text: string;
  fontFamily: string;
  textColor: string;
}

/** ダウンロードした絵文字の設定。画像はここから描き直す */
export type SavedEmoji =
  | { kind: "image" | MotionEffect; frame: SavedEmojiFrame; background?: BackgroundMode }
  | { kind: "gif"; frames: SavedEmojiFrame[]; frameDelay: number; background?: BackgroundMode };
