import { describe, expect, it } from "vitest";
import type { SavedEmoji } from "../types/emoji";
import { emojiKey } from "../utils/emojiHistory";
import { selectRainEmojis } from "./useEmojiRain";

const frame = { text: "今", fontFamily: "'Noto Sans JP'", textColor: "#000000" };
const current: SavedEmoji = { kind: "image", frame, background: "white" };
const saved: SavedEmoji = { kind: "bounce", frame };

describe("selectRainEmojis", () => {
  it("編集中の絵文字と同じ旧履歴は除き、同じ文字でも動きが違えば残す", () => {
    const old: SavedEmoji = { kind: "image", frame };

    const emojis = selectRainEmojis(current, [old, saved]);

    expect(emojis).toEqual([current, saved]);
  });

  it("編集中の絵文字がなければ履歴だけを使う", () => {
    expect(selectRainEmojis(null, [saved])).toEqual([saved]);
  });

  it("履歴が多くても編集中の絵文字を含めて最大10種類にする", () => {
    const history = Array.from({ length: 12 }, (_, i): SavedEmoji => ({
      kind: "image", frame: { ...frame, text: String(i) },
    }));

    const emojis = selectRainEmojis(current, history);

    expect(emojis).toHaveLength(10);
    expect(emojis[0]).toEqual(current);
    expect(new Set(emojis.map(emojiKey)).size).toBe(10);
    for (const emoji of emojis.slice(1)) expect(history).toContainEqual(emoji);
  });

  it("入力も履歴もなければ色違いの見本を使う", () => {
    const emojis = selectRainEmojis(null, []);

    expect(emojis).toHaveLength(10);
    for (const emoji of emojis) {
      expect(emoji).toMatchObject({ kind: "image", frame: { text: "emo\nemo" } });
    }
    const colors = emojis.map(emoji => emoji.kind === "image" ? emoji.frame.textColor : null);
    expect(new Set(colors).size).toBe(10);
  });
});
