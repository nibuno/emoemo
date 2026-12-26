import { FONTS, TEMPO_OPTIONS } from "../constants";
import type { BackgroundMode } from "../types";
import type { EditorState } from "../types/editor";
import type { EmojiFrame, NewEmoji } from "../types/emoji";
import type { GifFrame } from "../types/gif";

// emojiKey は JSON.stringify で比較するので、コマも絵文字も履歴と同じプロパティ順で作る。
export function toEmojiFrame(frame: GifFrame): EmojiFrame {
  return {
    text: frame.text,
    fontFamily: FONTS[frame.fontIndex].value,
    textColor: frame.textColor,
  };
}

function toSelectedEmoji(state: EditorState): NewEmoji | null {
  const frame = state.frames[state.selectedIndex] ?? state.frames[0];
  if (!frame?.text.trim()) return null;

  const kind = state.mode === "motion" ? state.motion : "image";
  return { kind, frame: toEmojiFrame(frame), background: state.background };
}

function toSequenceEmoji(frames: GifFrame[], tempoIndex: number, background: BackgroundMode): NewEmoji {
  return {
    kind: "gif",
    frames: frames.map(toEmojiFrame),
    frameDelay: TEMPO_OPTIONS[tempoIndex].delay,
    background,
  };
}

export function toDownloadEmoji(state: EditorState): NewEmoji | null {
  if (state.mode !== "sequence") return toSelectedEmoji(state);

  const { frames, tempoIndex, background } = state;
  if (frames.length < 2 || frames.some((frame) => !frame.text.trim())) return null;
  return toSequenceEmoji(frames, tempoIndex, background);
}

export function toRainEmoji(state: EditorState): NewEmoji | null {
  if (state.mode !== "sequence") return toSelectedEmoji(state);

  const { frames, tempoIndex, background } = state;
  const filled = frames.filter((frame) => frame.text.trim());
  if (filled.length === 0) return null;
  if (filled.length === 1) return { kind: "image", frame: toEmojiFrame(filled[0]), background };
  return toSequenceEmoji(filled, tempoIndex, background);
}
