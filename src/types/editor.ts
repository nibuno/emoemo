import type { MotionEffect } from "../utils/textMotions";
import type { CreationMode } from "./emoji";
import type { GifFrame } from "./gif";
import type { BackgroundMode } from "./index";

export interface EditorState {
  mode: CreationMode;
  motion: MotionEffect;
  frames: GifFrame[];
  selectedIndex: number;
  tempoIndex: number;
  background: BackgroundMode;
}
