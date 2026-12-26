import type { MotionEffect } from "../utils/textMotions";
import type { BackgroundMode } from "./index";

export type CreationMode = "text" | "sequence" | "motion";

export interface EmojiFrame {
  text: string;
  fontFamily: string;
  textColor: string;
}

/** ダウンロードした絵文字の設定。画像はここから描き直す */
export type SavedEmoji =
  | { kind: "image" | MotionEffect; frame: EmojiFrame; background?: BackgroundMode }
  | { kind: "gif"; frames: EmojiFrame[]; frameDelay: number; background?: BackgroundMode };

/** 背景を省略できるのは旧履歴だけ */
export type NewEmoji = SavedEmoji & { background: BackgroundMode };
