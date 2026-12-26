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
  pendingSuggestion: { requestId: number; index: number } | null;
}

export type EditorAction =
  | { type: "changeMode"; mode: CreationMode }
  | { type: "addFrame" }
  | { type: "deleteFrame"; index: number }
  | { type: "selectFrame"; index: number }
  | { type: "changeText"; index: number; text: string }
  | { type: "changeColor"; textColor: string }
  | { type: "changeFont"; fontIndex: number }
  | { type: "changeMotion"; motion: MotionEffect }
  | { type: "changeTempo"; tempoIndex: number }
  | { type: "changeBackground"; background: BackgroundMode }
  | { type: "requestSuggestion"; requestId: number }
  | { type: "receiveSuggestion"; requestId: number; textColor: string; fontIndex: number; motion?: MotionEffect }
  | { type: "failSuggestion"; requestId: number };
