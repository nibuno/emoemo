import { useCallback, useRef, useState } from "react";
import { CANVAS_SIZE, COLOR_OPTIONS, FONTS } from "../constants";
import { toRainEmoji } from "../editor/emoji";
import type { EditorState } from "../types/editor";
import type { SavedEmoji } from "../types/emoji";
import type { EmojiDrop } from "../types/emojiRain";
import { emojiKey, loadEmojiHistory } from "../utils/emojiHistory";
import { renderSavedEmoji } from "../utils/emojiImage";

const RAIN_DROP_COUNT = 40;
const MAX_RAIN_DROPS = 200;
const MAX_RAIN_KINDS = 10;
const SAMPLE_EMOJI_TEXT = "emo\nemo";

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function createSampleEmojis(): SavedEmoji[] {
  return COLOR_OPTIONS.map((color) => ({
    kind: "image",
    frame: {
      text: SAMPLE_EMOJI_TEXT,
      fontFamily: pickRandom(FONTS).value,
      textColor: color.value,
    },
  }));
}

export function selectRainEmojis(current: SavedEmoji | null, history: readonly SavedEmoji[]): SavedEmoji[] {
  const currentKey = current ? emojiKey(current) : null;
  const others = shuffle(history.filter((saved) => emojiKey(saved) !== currentKey));
  const picked = (current ? [current, ...others] : others).slice(0, MAX_RAIN_KINDS);
  return picked.length > 0 ? picked : createSampleEmojis();
}

async function createRainSources(editor: EditorState): Promise<string[]> {
  const emojis = selectRainEmojis(toRainEmoji(editor), loadEmojiHistory());
  // 一部の描画に失敗しても、描けたものだけで降らせる
  const results = await Promise.allSettled(emojis.map((emoji) => renderSavedEmoji(emoji, CANVAS_SIZE)));
  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

function createEmojiDrops(startId: number, sources: string[]): EmojiDrop[] {
  return Array.from({ length: RAIN_DROP_COUNT }, (_, i) => ({
    id: startId + i,
    src: pickRandom(sources),
    left: randomBetween(0, 100),
    size: randomBetween(32, 64),
    duration: randomBetween(2000, 3500),
    delay: randomBetween(0, 1500),
    drift: randomBetween(-80, 80),
    spin: randomBetween(-360, 360),
  }));
}

export function useEmojiRain(editor: EditorState) {
  const nextDropIdRef = useRef(0);
  const [emojiDrops, setEmojiDrops] = useState<EmojiDrop[]>([]);

  const startEmojiRain = useCallback(async () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sources = await createRainSources(editor);
    if (sources.length === 0) return;
    const newDrops = createEmojiDrops(nextDropIdRef.current, sources);
    nextDropIdRef.current += newDrops.length;
    setEmojiDrops((current) => [...current, ...newDrops].slice(-MAX_RAIN_DROPS));
  }, [editor]);

  const handleEmojiDropEnd = useCallback((id: number) => {
    setEmojiDrops((current) => current.filter((drop) => drop.id !== id));
  }, []);

  return { emojiDrops, startEmojiRain, handleEmojiDropEnd };
}
