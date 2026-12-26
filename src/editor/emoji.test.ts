import { describe, expect, it } from "vitest";
import type { EditorState } from "../types/editor";
import type { GifFrame } from "../types/gif";
import { toDownloadEmoji, toRainEmoji } from "./emoji";

const empty = { text: "", fontIndex: 0, textColor: "#000000" };
const blank = { ...empty, text: " 　\n" };
const first = { ...empty, text: "えも" };
const second = { text: " えも！\n", fontIndex: 2, textColor: "#EF4444" };
const firstFrame = { text: "えも", fontFamily: "'Noto Sans JP'", textColor: "#000000" };
const secondFrame = { text: " えも！\n", fontFamily: "'Noto Serif JP'", textColor: "#EF4444" };

const sequence: EditorState = {
  mode: "sequence",
  motion: "shake",
  frames: [first, second],
  selectedIndex: 1,
  tempoIndex: 0,
  background: "dark",
  pendingSuggestion: null,
};

describe.each([
  ["ひとこと", "text", "image"],
  ["動く文字", "motion", "shake"],
] as const)("%s", (_, mode, kind) => {
  it.each<[string, GifFrame[]]>([
    ["空", [empty]],
    ["空白だけ", [blank]],
    ["ほかのコマだけ入力済み", [empty, first]],
  ])("選択中のコマが未入力（%s）なら保存も雨も対象外にする", (_, frames) => {
    const state = { ...sequence, mode, frames, selectedIndex: 0 };

    expect(toDownloadEmoji(state)).toBeNull();
    expect(toRainEmoji(state)).toBeNull();
  });

  it.each<[string, GifFrame[]]>([
    ["入力途中", [empty, second]],
    ["全コマ入力済み", [first, second]],
  ])("%sでも選択中のコマだけを元の文字と書式で使う", (_, frames) => {
    const state = { ...sequence, mode, frames };

    const download = toDownloadEmoji(state);
    const rain = toRainEmoji(state);

    const expected = { kind, frame: secondFrame, background: "dark" };
    expect(download).toEqual(expected);
    expect(rain).toEqual(expected);
  });
});

describe("コマ送り", () => {
  it.each<[string, GifFrame[]]>([
    ["空", [empty, empty]],
    ["空白だけ", [blank, blank]],
  ])("%sなら保存も雨も対象外にする", (_, frames) => {
    const state = { ...sequence, frames };

    expect(toDownloadEmoji(state)).toBeNull();
    expect(toRainEmoji(state)).toBeNull();
  });

  it.each([
    ["選択中", 1],
    ["未選択", 0],
  ])("3コマ中1コマが空白（%s）なら保存できず、雨では残り2コマを順に再生する", (_, selectedIndex) => {
    const state = { ...sequence, frames: [first, blank, second], selectedIndex, tempoIndex: 2 };

    const download = toDownloadEmoji(state);
    const rain = toRainEmoji(state);

    expect(download).toBeNull();
    expect(rain).toEqual({ kind: "gif", frames: [firstFrame, secondFrame], frameDelay: 1500, background: "dark" });
  });

  it("入力済みが1コマなら保存できず、雨では選択中でなくても静止画にする", () => {
    const state = { ...sequence, frames: [empty, blank, second] };

    const download = toDownloadEmoji(state);
    const rain = toRainEmoji(state);

    expect(download).toBeNull();
    expect(rain).toEqual({ kind: "image", frame: secondFrame, background: "dark" });
  });

  it("コマ自体が1つしかなければ入力済みでも保存できない", () => {
    const state = { ...sequence, frames: [first], selectedIndex: 0 };

    expect(toDownloadEmoji(state)).toBeNull();
  });

  it("全コマ入力済みなら保存と雨の両方で各コマの書式と選んだテンポを使う", () => {
    const download = toDownloadEmoji(sequence);
    const rain = toRainEmoji(sequence);

    const expected = { kind: "gif", frames: [firstFrame, secondFrame], frameDelay: 450, background: "dark" };
    expect(download).toEqual(expected);
    expect(rain).toEqual(expected);
  });
});

describe("履歴の重複判定", () => {
  const single: EditorState = {
    ...sequence,
    mode: "text",
    motion: "spin",
    frames: [first],
    selectedIndex: 0,
    background: "transparent",
  };

  it.each([
    ["ひとこと", single, { kind: "image", frame: firstFrame, background: "transparent" }],
    ["動く文字", { ...single, mode: "motion" }, { kind: "spin", frame: firstFrame, background: "transparent" }],
    ["コマ送り", sequence, { kind: "gif", frames: [firstFrame, secondFrame], frameDelay: 450, background: "dark" }],
  ] as const)("%sのプロパティをコマの中まで従来と同じ順で作る", (_, state, expected) => {
    const download = toDownloadEmoji(state);
    const rain = toRainEmoji(state);

    expect(JSON.stringify(download)).toBe(JSON.stringify(expected));
    expect(JSON.stringify(rain)).toBe(JSON.stringify(expected));
  });
});
